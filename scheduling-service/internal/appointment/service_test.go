package appointment_test

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"orvalho/scheduling/internal/appointment"
	"orvalho/scheduling/internal/catalog"
	"orvalho/scheduling/internal/database"
)

type fakeCatalog struct {
	clients       map[int64]catalog.Client
	professionals map[int64]catalog.Professional
	services      map[int64]catalog.Service
}

func (f *fakeCatalog) Client(_ context.Context, id int64) (catalog.Client, error) {
	if item, ok := f.clients[id]; ok {
		return item, nil
	}
	return catalog.Client{}, catalog.ErrNotFound
}

func (f *fakeCatalog) Professional(_ context.Context, id int64) (catalog.Professional, error) {
	if item, ok := f.professionals[id]; ok {
		return item, nil
	}
	return catalog.Professional{}, catalog.ErrNotFound
}

func (f *fakeCatalog) Service(_ context.Context, id int64) (catalog.Service, error) {
	if item, ok := f.services[id]; ok {
		return item, nil
	}
	return catalog.Service{}, catalog.ErrNotFound
}

type fixture struct {
	service  *appointment.Service
	catalog  *fakeCatalog
	location *time.Location
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	location, err := time.LoadLocation("America/Sao_Paulo")
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	db, err := database.Open(ctx, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })

	fake := &fakeCatalog{
		clients: map[int64]catalog.Client{
			1: {ID: 1, Name: "Mariana Costa"},
			2: {ID: 2, Name: "Rafael Almeida"},
		},
		professionals: map[int64]catalog.Professional{
			1: {ID: 1, Name: "Ana Ribeiro", Active: true},
			2: {ID: 2, Name: "Bruno Lima", Active: false},
		},
		services: map[int64]catalog.Service{
			1: {ID: 1, Name: "Corte masculino", DurationMinutes: 30, Price: 60, Active: true},
			2: {ID: 2, Name: "Limpeza de pele", DurationMinutes: 90, Price: 180, Active: true},
		},
	}
	now := time.Date(2026, 12, 14, 7, 0, 0, 0, location)
	service := appointment.NewService(
		appointment.NewSQLiteRepository(db, location),
		fake,
		appointment.Schedule{
			Location:    location,
			OpenHour:    8,
			CloseHour:   18,
			SlotMinutes: 30,
			ClosedDays:  []time.Weekday{time.Sunday},
		},
		appointment.WithClock(func() time.Time { return now }),
	)
	return fixture{service: service, catalog: fake, location: location}
}

func input(clientID int64, startAt string) appointment.Input {
	return appointment.Input{ClientID: clientID, ProfessionalID: 1, ServiceID: 1, StartAt: startAt}
}

func assertFieldError(t *testing.T, err error, field string) {
	t.Helper()
	var validation *appointment.ValidationError
	if !errors.As(err, &validation) {
		t.Fatalf("esperado erro de validacao, obtido %v", err)
	}
	if _, ok := validation.Fields[field]; !ok {
		t.Fatalf("esperado erro no campo %s, obtido %v", field, validation.Fields)
	}
}

func assertConflict(t *testing.T, err error) {
	t.Helper()
	var conflict *appointment.ConflictError
	if !errors.As(err, &conflict) {
		t.Fatalf("esperado conflito, obtido %v", err)
	}
}

func TestCreateSnapshotsCatalogData(t *testing.T) {
	f := newFixture(t)
	created, err := f.service.Create(context.Background(), input(1, "2026-12-14T09:00"))
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if created.ID == 0 {
		t.Fatal("id nao foi gerado")
	}
	if created.ClientName != "Mariana Costa" || created.ProfessionalName != "Ana Ribeiro" || created.ServiceName != "Corte masculino" {
		t.Fatalf("dados do catalogo nao foram copiados: %+v", created)
	}
	if got := created.EndAt.Format("15:04"); got != "09:30" {
		t.Fatalf("termino esperado 09:30, obtido %s", got)
	}
	if created.Status != appointment.StatusScheduled || created.Price != 60 {
		t.Fatalf("status ou preco inesperados: %s %.2f", created.Status, created.Price)
	}
}

func TestCreateValidatesInput(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()

	_, err := f.service.Create(ctx, appointment.Input{})
	assertFieldError(t, err, "clientId")

	_, err = f.service.Create(ctx, input(1, "2026-12-13T09:00"))
	assertFieldError(t, err, "startAt")

	_, err = f.service.Create(ctx, input(1, "data-invalida"))
	assertFieldError(t, err, "startAt")

	_, err = f.service.Create(ctx, input(99, "2026-12-14T09:00"))
	assertFieldError(t, err, "clientId")

	inactive := input(1, "2026-12-14T09:00")
	inactive.ProfessionalID = 2
	_, err = f.service.Create(ctx, inactive)
	assertFieldError(t, err, "professionalId")
}

func TestCreateRespectsBusinessHours(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()

	_, err := f.service.Create(ctx, input(1, "2026-12-14T17:45"))
	assertFieldError(t, err, "startAt")

	_, err = f.service.Create(ctx, input(1, "2026-12-14T07:30"))
	assertFieldError(t, err, "startAt")

	_, err = f.service.Create(ctx, input(1, "2026-12-20T10:00"))
	assertFieldError(t, err, "startAt")

	if _, err := f.service.Create(ctx, input(1, "2026-12-14T17:30")); err != nil {
		t.Fatalf("ultimo horario do dia deveria ser aceito: %v", err)
	}
}

func TestCreateRejectsOverlappingAppointments(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	if _, err := f.service.Create(ctx, input(1, "2026-12-14T09:00")); err != nil {
		t.Fatal(err)
	}

	_, err := f.service.Create(ctx, input(2, "2026-12-14T09:15"))
	assertConflict(t, err)

	if _, err := f.service.Create(ctx, input(2, "2026-12-14T09:30")); err != nil {
		t.Fatalf("horario adjacente deveria ser aceito: %v", err)
	}
}

func TestCancelledAppointmentReleasesSlot(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	created, err := f.service.Create(ctx, input(1, "2026-12-14T10:00"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.ChangeStatus(ctx, created.ID, "CANCELLED"); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.Create(ctx, input(2, "2026-12-14T10:00")); err != nil {
		t.Fatalf("horario cancelado deveria ficar livre: %v", err)
	}
}

func TestStatusTransitions(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	created, err := f.service.Create(ctx, input(1, "2026-12-14T11:00"))
	if err != nil {
		t.Fatal(err)
	}

	confirmed, err := f.service.ChangeStatus(ctx, created.ID, "CONFIRMED")
	if err != nil || confirmed.Status != appointment.StatusConfirmed {
		t.Fatalf("confirmacao falhou: %v", err)
	}

	_, err = f.service.ChangeStatus(ctx, created.ID, "COMPLETED")
	assertConflict(t, err)

	_, err = f.service.ChangeStatus(ctx, created.ID, "INEXISTENTE")
	assertFieldError(t, err, "status")

	if _, err := f.service.ChangeStatus(ctx, created.ID, "CANCELLED"); err != nil {
		t.Fatal(err)
	}

	_, err = f.service.ChangeStatus(ctx, created.ID, "CONFIRMED")
	assertConflict(t, err)

	_, err = f.service.Update(ctx, created.ID, input(1, "2026-12-14T12:00"))
	assertConflict(t, err)
}

func TestUpdateKeepsOwnSlotAvailable(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	created, err := f.service.Create(ctx, input(1, "2026-12-14T09:00"))
	if err != nil {
		t.Fatal(err)
	}
	changed := input(1, "2026-12-14T09:00")
	changed.ServiceID = 2
	updated, err := f.service.Update(ctx, created.ID, changed)
	if err != nil {
		t.Fatalf("atualizacao no mesmo horario deveria ser aceita: %v", err)
	}
	if updated.DurationMinutes != 90 || updated.EndAt.Format("15:04") != "10:30" {
		t.Fatalf("duracao nao atualizada: %+v", updated)
	}
}

func TestAvailabilityExcludesBusySlots(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	created, err := f.service.Create(ctx, input(1, "2026-12-14T09:00"))
	if err != nil {
		t.Fatal(err)
	}

	slots, err := f.service.Availability(ctx, 1, 1, "2026-12-14", 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(slots) != 19 {
		t.Fatalf("esperados 19 horarios livres, obtidos %d", len(slots))
	}
	for _, slot := range slots {
		if slot.Start == "09:00" {
			t.Fatal("horario ocupado foi retornado como livre")
		}
	}

	withOwn, err := f.service.Availability(ctx, 1, 1, "2026-12-14", created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(withOwn) != 20 {
		t.Fatalf("esperados 20 horarios ao ignorar o proprio agendamento, obtidos %d", len(withOwn))
	}

	sunday, err := f.service.Availability(ctx, 1, 1, "2026-12-20", 0)
	if err != nil || len(sunday) != 0 {
		t.Fatalf("domingo nao deveria ter horarios: %v %d", err, len(sunday))
	}
}

func TestListFiltersAndStats(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	first, err := f.service.Create(ctx, input(1, "2026-12-14T09:00"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.Create(ctx, input(2, "2026-12-15T09:00")); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.ChangeStatus(ctx, first.ID, "CONFIRMED"); err != nil {
		t.Fatal(err)
	}

	day := time.Date(2026, 12, 14, 0, 0, 0, 0, f.location)
	items, total, err := f.service.List(ctx, appointment.Filter{From: day, To: day.AddDate(0, 0, 1)})
	if err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("filtro por data falhou: %v total=%d", err, total)
	}

	_, total, err = f.service.List(ctx, appointment.Filter{Status: appointment.StatusConfirmed})
	if err != nil || total != 1 {
		t.Fatalf("filtro por status falhou: %v total=%d", err, total)
	}

	_, total, err = f.service.List(ctx, appointment.Filter{Search: "rafael"})
	if err != nil || total != 1 {
		t.Fatalf("busca por nome falhou: %v total=%d", err, total)
	}

	stats, err := f.service.Stats(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if stats.Today != 1 || stats.Upcoming != 2 || stats.ExpectedRevenueThisMonth != 120 {
		t.Fatalf("estatisticas inesperadas: %+v", stats)
	}
}
