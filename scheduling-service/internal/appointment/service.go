package appointment

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"orvalho/scheduling/internal/catalog"
)

type CatalogReader interface {
	Client(ctx context.Context, id int64) (catalog.Client, error)
	Professional(ctx context.Context, id int64) (catalog.Professional, error)
	Service(ctx context.Context, id int64) (catalog.Service, error)
}

type Schedule struct {
	Location    *time.Location
	OpenHour    int
	CloseHour   int
	SlotMinutes int
	ClosedDays  []time.Weekday
}

func (s Schedule) closedOn(day time.Weekday) bool {
	for _, closed := range s.ClosedDays {
		if closed == day {
			return true
		}
	}
	return false
}

func (s Schedule) bounds(day time.Time) (time.Time, time.Time) {
	open := time.Date(day.Year(), day.Month(), day.Day(), s.OpenHour, 0, 0, 0, s.Location)
	closeAt := time.Date(day.Year(), day.Month(), day.Day(), s.CloseHour, 0, 0, 0, s.Location)
	return open, closeAt
}

func (s Schedule) validate(start, end time.Time) string {
	if s.closedOn(start.Weekday()) {
		return "Nao ha atendimento neste dia da semana"
	}
	open, closeAt := s.bounds(start)
	if start.Before(open) || end.After(closeAt) {
		return fmt.Sprintf("Horario fora do expediente (%02d:00 as %02d:00)", s.OpenHour, s.CloseHour)
	}
	return ""
}

type Option func(*Service)

func WithClock(now func() time.Time) Option {
	return func(s *Service) {
		s.now = now
	}
}

type Service struct {
	repo     Repository
	catalog  CatalogReader
	schedule Schedule
	now      func() time.Time
	mu       sync.Mutex
}

func NewService(repo Repository, catalogReader CatalogReader, schedule Schedule, options ...Option) *Service {
	service := &Service{
		repo:     repo,
		catalog:  catalogReader,
		schedule: schedule,
		now:      time.Now,
	}
	for _, option := range options {
		option(service)
	}
	return service
}

func (s *Service) Location() *time.Location {
	return s.schedule.Location
}

func (s *Service) Get(ctx context.Context, id int64) (*Appointment, error) {
	return s.repo.FindByID(ctx, id)
}

func (s *Service) List(ctx context.Context, filter Filter) ([]Appointment, int, error) {
	if filter.Size <= 0 {
		filter.Size = 20
	}
	if filter.Size > 100 {
		filter.Size = 100
	}
	if filter.Page < 0 {
		filter.Page = 0
	}
	return s.repo.List(ctx, filter)
}

func (s *Service) Create(ctx context.Context, input Input) (*Appointment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	appointment := &Appointment{Status: StatusScheduled}
	if err := s.prepare(ctx, appointment, input); err != nil {
		return nil, err
	}
	if err := s.repo.Create(ctx, appointment); err != nil {
		return nil, err
	}
	return appointment, nil
}

func (s *Service) Update(ctx context.Context, id int64, input Input) (*Appointment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	appointment, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if !appointment.Status.Editable() {
		return nil, &ConflictError{Message: "Agendamentos concluidos, cancelados ou com falta nao podem ser alterados"}
	}
	if err := s.prepare(ctx, appointment, input); err != nil {
		return nil, err
	}
	if err := s.repo.Update(ctx, appointment); err != nil {
		return nil, err
	}
	return appointment, nil
}

func (s *Service) ChangeStatus(ctx context.Context, id int64, raw string) (*Appointment, error) {
	next, ok := ParseStatus(raw)
	if !ok {
		return nil, fieldError("status", "Status invalido")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	appointment, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if appointment.Status == next {
		return appointment, nil
	}
	if !appointment.Status.CanTransitionTo(next) {
		return nil, &ConflictError{Message: fmt.Sprintf("Nao e possivel alterar de %s para %s",
			appointment.Status.Label(), next.Label())}
	}
	if (next == StatusCompleted || next == StatusNoShow) && appointment.StartAt.After(s.now()) {
		return nil, &ConflictError{Message: "Este status so pode ser aplicado apos o inicio do atendimento"}
	}
	appointment.Status = next
	if err := s.repo.Update(ctx, appointment); err != nil {
		return nil, err
	}
	return appointment, nil
}

func (s *Service) Delete(ctx context.Context, id int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.repo.Delete(ctx, id)
}

func (s *Service) Availability(ctx context.Context, professionalID, serviceID int64, date string, excludeID int64) ([]Slot, error) {
	fields := map[string]string{}
	if professionalID <= 0 {
		fields["professionalId"] = "Selecione um profissional"
	}
	if serviceID <= 0 {
		fields["serviceId"] = "Selecione um servico"
	}
	day, err := time.ParseInLocation(DateLayout, strings.TrimSpace(date), s.schedule.Location)
	if err != nil {
		fields["date"] = "Data invalida"
	}
	if len(fields) > 0 {
		return nil, &ValidationError{Fields: fields}
	}

	professional, err := s.catalog.Professional(ctx, professionalID)
	if err != nil {
		return nil, referenceError(err, "professionalId", "Profissional nao encontrado")
	}
	if !professional.Active {
		return nil, fieldError("professionalId", "Profissional inativo")
	}
	offering, err := s.catalog.Service(ctx, serviceID)
	if err != nil {
		return nil, referenceError(err, "serviceId", "Servico nao encontrado")
	}

	slots := make([]Slot, 0)
	if s.schedule.closedOn(day.Weekday()) {
		return slots, nil
	}
	open, closeAt := s.schedule.bounds(day)
	busy, err := s.repo.ListBusy(ctx, professionalID, open, closeAt)
	if err != nil {
		return nil, err
	}
	duration := time.Duration(offering.DurationMinutes) * time.Minute
	step := time.Duration(s.schedule.SlotMinutes) * time.Minute
	now := s.now()
	for start := open; !start.Add(duration).After(closeAt); start = start.Add(step) {
		end := start.Add(duration)
		if !start.After(now) || overlapsAny(busy, start, end, excludeID) {
			continue
		}
		slots = append(slots, Slot{Start: start.Format("15:04"), End: end.Format("15:04")})
	}
	return slots, nil
}

func (s *Service) Stats(ctx context.Context) (Stats, error) {
	now := s.now().In(s.schedule.Location)
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, s.schedule.Location)
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, s.schedule.Location)
	return s.repo.Stats(ctx, StatsPeriod{
		Now:        now,
		DayStart:   dayStart,
		DayEnd:     dayStart.AddDate(0, 0, 1),
		MonthStart: monthStart,
		MonthEnd:   monthStart.AddDate(0, 1, 0),
	})
}

func (s *Service) prepare(ctx context.Context, appointment *Appointment, input Input) error {
	fields := map[string]string{}
	if input.ClientID <= 0 {
		fields["clientId"] = "Selecione um cliente"
	}
	if input.ProfessionalID <= 0 {
		fields["professionalId"] = "Selecione um profissional"
	}
	if input.ServiceID <= 0 {
		fields["serviceId"] = "Selecione um servico"
	}
	notes := strings.TrimSpace(input.Notes)
	if utf8.RuneCountInString(notes) > 500 {
		fields["notes"] = "Observacoes devem ter no maximo 500 caracteres"
	}
	start, err := ParseDateTime(input.StartAt, s.schedule.Location)
	if err != nil {
		fields["startAt"] = "Informe data e horario validos"
	} else if !start.After(s.now()) {
		fields["startAt"] = "O horario deve estar no futuro"
	}
	if len(fields) > 0 {
		return &ValidationError{Fields: fields}
	}

	client, err := s.catalog.Client(ctx, input.ClientID)
	if err != nil {
		return referenceError(err, "clientId", "Cliente nao encontrado")
	}
	professional, err := s.catalog.Professional(ctx, input.ProfessionalID)
	if err != nil {
		return referenceError(err, "professionalId", "Profissional nao encontrado")
	}
	if !professional.Active {
		return fieldError("professionalId", "Profissional inativo")
	}
	offering, err := s.catalog.Service(ctx, input.ServiceID)
	if err != nil {
		return referenceError(err, "serviceId", "Servico nao encontrado")
	}
	if !offering.Active {
		return fieldError("serviceId", "Servico inativo")
	}

	end := start.Add(time.Duration(offering.DurationMinutes) * time.Minute)
	if message := s.schedule.validate(start, end); message != "" {
		return fieldError("startAt", message)
	}
	busy, err := s.repo.ProfessionalBusy(ctx, professional.ID, start, end, appointment.ID)
	if err != nil {
		return err
	}
	if busy {
		return &ConflictError{Message: "O profissional ja possui um agendamento neste horario"}
	}
	busy, err = s.repo.ClientBusy(ctx, client.ID, start, end, appointment.ID)
	if err != nil {
		return err
	}
	if busy {
		return &ConflictError{Message: "O cliente ja possui um agendamento neste horario"}
	}

	appointment.ClientID = client.ID
	appointment.ClientName = client.Name
	appointment.ProfessionalID = professional.ID
	appointment.ProfessionalName = professional.Name
	appointment.ServiceID = offering.ID
	appointment.ServiceName = offering.Name
	appointment.StartAt = start
	appointment.EndAt = end
	appointment.DurationMinutes = offering.DurationMinutes
	appointment.Price = offering.Price
	appointment.Notes = notes
	return nil
}

func overlapsAny(items []Appointment, start, end time.Time, excludeID int64) bool {
	for _, item := range items {
		if item.ID == excludeID {
			continue
		}
		if item.StartAt.Before(end) && item.EndAt.After(start) {
			return true
		}
	}
	return false
}

func referenceError(err error, field, message string) error {
	if errors.Is(err, catalog.ErrNotFound) {
		return fieldError(field, message)
	}
	return fmt.Errorf("%w: %v", ErrCatalogUnavailable, err)
}
