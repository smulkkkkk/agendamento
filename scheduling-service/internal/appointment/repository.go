package appointment

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

type Repository interface {
	Create(ctx context.Context, a *Appointment) error
	Update(ctx context.Context, a *Appointment) error
	FindByID(ctx context.Context, id int64) (*Appointment, error)
	Delete(ctx context.Context, id int64) error
	List(ctx context.Context, filter Filter) ([]Appointment, int, error)
	Count(ctx context.Context) (int, error)
	ProfessionalBusy(ctx context.Context, professionalID int64, start, end time.Time, excludeID int64) (bool, error)
	ClientBusy(ctx context.Context, clientID int64, start, end time.Time, excludeID int64) (bool, error)
	ListBusy(ctx context.Context, professionalID int64, from, to time.Time) ([]Appointment, error)
	Stats(ctx context.Context, period StatsPeriod) (Stats, error)
}

const selectColumns = `id, client_id, client_name, professional_id, professional_name, service_id, service_name,
	start_at, end_at, duration_minutes, price, status, notes, created_at, updated_at`

const inactiveStatuses = `('CANCELLED', 'NO_SHOW')`

type SQLiteRepository struct {
	db       *sql.DB
	location *time.Location
}

func NewSQLiteRepository(db *sql.DB, location *time.Location) *SQLiteRepository {
	return &SQLiteRepository{db: db, location: location}
}

func (r *SQLiteRepository) Create(ctx context.Context, a *Appointment) error {
	now := time.Now().UTC()
	a.CreatedAt = now
	a.UpdatedAt = now
	result, err := r.db.ExecContext(ctx, `
		INSERT INTO appointments (client_id, client_name, professional_id, professional_name, service_id,
			service_name, start_at, end_at, duration_minutes, price, status, notes, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		a.ClientID, a.ClientName, a.ProfessionalID, a.ProfessionalName, a.ServiceID, a.ServiceName,
		r.wall(a.StartAt), r.wall(a.EndAt), a.DurationMinutes, a.Price, string(a.Status), a.Notes,
		now.Format(time.RFC3339Nano), now.Format(time.RFC3339Nano))
	if err != nil {
		return fmt.Errorf("inserir agendamento: %w", err)
	}
	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("obter id do agendamento: %w", err)
	}
	a.ID = id
	return nil
}

func (r *SQLiteRepository) Update(ctx context.Context, a *Appointment) error {
	now := time.Now().UTC()
	result, err := r.db.ExecContext(ctx, `
		UPDATE appointments SET client_id = ?, client_name = ?, professional_id = ?, professional_name = ?,
			service_id = ?, service_name = ?, start_at = ?, end_at = ?, duration_minutes = ?, price = ?,
			status = ?, notes = ?, updated_at = ?
		WHERE id = ?`,
		a.ClientID, a.ClientName, a.ProfessionalID, a.ProfessionalName, a.ServiceID, a.ServiceName,
		r.wall(a.StartAt), r.wall(a.EndAt), a.DurationMinutes, a.Price, string(a.Status), a.Notes,
		now.Format(time.RFC3339Nano), a.ID)
	if err != nil {
		return fmt.Errorf("atualizar agendamento: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	a.UpdatedAt = now
	return nil
}

func (r *SQLiteRepository) FindByID(ctx context.Context, id int64) (*Appointment, error) {
	row := r.db.QueryRowContext(ctx, `SELECT `+selectColumns+` FROM appointments WHERE id = ?`, id)
	a, err := r.scan(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return a, nil
}

func (r *SQLiteRepository) Delete(ctx context.Context, id int64) error {
	result, err := r.db.ExecContext(ctx, `DELETE FROM appointments WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("remover agendamento: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *SQLiteRepository) List(ctx context.Context, filter Filter) ([]Appointment, int, error) {
	var conditions []string
	var args []any
	if !filter.From.IsZero() {
		conditions = append(conditions, "start_at >= ?")
		args = append(args, r.wall(filter.From))
	}
	if !filter.To.IsZero() {
		conditions = append(conditions, "start_at < ?")
		args = append(args, r.wall(filter.To))
	}
	if filter.ProfessionalID > 0 {
		conditions = append(conditions, "professional_id = ?")
		args = append(args, filter.ProfessionalID)
	}
	if filter.ClientID > 0 {
		conditions = append(conditions, "client_id = ?")
		args = append(args, filter.ClientID)
	}
	if filter.Status != "" {
		conditions = append(conditions, "status = ?")
		args = append(args, string(filter.Status))
	}
	if search := strings.TrimSpace(filter.Search); search != "" {
		conditions = append(conditions, "(client_name LIKE ? OR professional_name LIKE ? OR service_name LIKE ?)")
		pattern := "%" + search + "%"
		args = append(args, pattern, pattern, pattern)
	}
	where := ""
	if len(conditions) > 0 {
		where = " WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM appointments`+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("contar agendamentos: %w", err)
	}

	query := `SELECT ` + selectColumns + ` FROM appointments` + where + ` ORDER BY start_at ASC, id ASC LIMIT ? OFFSET ?`
	pageArgs := append(append([]any{}, args...), filter.Size, filter.Page*filter.Size)
	items, err := r.query(ctx, query, pageArgs...)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *SQLiteRepository) Count(ctx context.Context) (int, error) {
	var total int
	err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM appointments`).Scan(&total)
	return total, err
}

func (r *SQLiteRepository) ProfessionalBusy(ctx context.Context, professionalID int64, start, end time.Time, excludeID int64) (bool, error) {
	return r.overlaps(ctx, "professional_id", professionalID, start, end, excludeID)
}

func (r *SQLiteRepository) ClientBusy(ctx context.Context, clientID int64, start, end time.Time, excludeID int64) (bool, error) {
	return r.overlaps(ctx, "client_id", clientID, start, end, excludeID)
}

func (r *SQLiteRepository) overlaps(ctx context.Context, column string, ownerID int64, start, end time.Time, excludeID int64) (bool, error) {
	var exists bool
	query := `SELECT EXISTS (SELECT 1 FROM appointments WHERE ` + column + ` = ?
		AND status NOT IN ` + inactiveStatuses + ` AND start_at < ? AND end_at > ? AND id <> ?)`
	err := r.db.QueryRowContext(ctx, query, ownerID, r.wall(end), r.wall(start), excludeID).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("verificar conflito de horario: %w", err)
	}
	return exists, nil
}

func (r *SQLiteRepository) ListBusy(ctx context.Context, professionalID int64, from, to time.Time) ([]Appointment, error) {
	return r.query(ctx, `SELECT `+selectColumns+` FROM appointments
		WHERE professional_id = ? AND status NOT IN `+inactiveStatuses+` AND start_at < ? AND end_at > ?
		ORDER BY start_at`, professionalID, r.wall(to), r.wall(from))
}

func (r *SQLiteRepository) Stats(ctx context.Context, period StatsPeriod) (Stats, error) {
	var stats Stats
	err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM appointments
		WHERE start_at >= ? AND start_at < ? AND status NOT IN `+inactiveStatuses,
		r.wall(period.DayStart), r.wall(period.DayEnd)).Scan(&stats.Today)
	if err != nil {
		return stats, fmt.Errorf("estatistica do dia: %w", err)
	}
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM appointments
		WHERE start_at >= ? AND status IN ('SCHEDULED', 'CONFIRMED')`, r.wall(period.Now)).Scan(&stats.Upcoming)
	if err != nil {
		return stats, fmt.Errorf("estatistica de proximos: %w", err)
	}
	rows, err := r.db.QueryContext(ctx, `SELECT status, COUNT(*), COALESCE(SUM(price), 0) FROM appointments
		WHERE start_at >= ? AND start_at < ? GROUP BY status`, r.wall(period.MonthStart), r.wall(period.MonthEnd))
	if err != nil {
		return stats, fmt.Errorf("estatistica do mes: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var status string
		var count int
		var total float64
		if err := rows.Scan(&status, &count, &total); err != nil {
			return stats, err
		}
		switch Status(status) {
		case StatusCompleted:
			stats.CompletedThisMonth = count
			stats.RevenueThisMonth = total
		case StatusCancelled:
			stats.CancelledThisMonth = count
		case StatusNoShow:
			stats.NoShowThisMonth = count
		case StatusScheduled, StatusConfirmed:
			stats.ExpectedRevenueThisMonth += total
		}
	}
	return stats, rows.Err()
}

func (r *SQLiteRepository) query(ctx context.Context, query string, args ...any) ([]Appointment, error) {
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("consultar agendamentos: %w", err)
	}
	defer rows.Close()
	items := make([]Appointment, 0)
	for rows.Next() {
		a, err := r.scan(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, *a)
	}
	return items, rows.Err()
}

type scanner interface {
	Scan(dest ...any) error
}

func (r *SQLiteRepository) scan(row scanner) (*Appointment, error) {
	var a Appointment
	var startAt, endAt, status, createdAt, updatedAt string
	err := row.Scan(&a.ID, &a.ClientID, &a.ClientName, &a.ProfessionalID, &a.ProfessionalName, &a.ServiceID,
		&a.ServiceName, &startAt, &endAt, &a.DurationMinutes, &a.Price, &status, &a.Notes, &createdAt, &updatedAt)
	if err != nil {
		return nil, err
	}
	if a.StartAt, err = time.ParseInLocation(DateTimeLayout, startAt, r.location); err != nil {
		return nil, err
	}
	if a.EndAt, err = time.ParseInLocation(DateTimeLayout, endAt, r.location); err != nil {
		return nil, err
	}
	if a.CreatedAt, err = time.Parse(time.RFC3339Nano, createdAt); err != nil {
		return nil, err
	}
	if a.UpdatedAt, err = time.Parse(time.RFC3339Nano, updatedAt); err != nil {
		return nil, err
	}
	a.Status = Status(status)
	return &a, nil
}

func (r *SQLiteRepository) wall(t time.Time) string {
	return t.In(r.location).Format(DateTimeLayout)
}
