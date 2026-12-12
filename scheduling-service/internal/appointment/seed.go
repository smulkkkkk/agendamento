package appointment

import (
	"context"
	"errors"
	"fmt"
	"time"

	"orvalho/scheduling/internal/catalog"
)

var demoServicesByProfessional = map[int64][]int64{
	1: {1, 6},
	2: {2, 3},
	3: {4},
	4: {5},
}

var demoHours = []int{9, 11, 14, 16}

func (s *Service) SeedDemo(ctx context.Context) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	total, err := s.repo.Count(ctx)
	if err != nil {
		return 0, err
	}
	if total > 0 {
		return 0, nil
	}

	clients, err := loadDemo(ctx, 1, 6, s.catalog.Client)
	if err != nil {
		return 0, err
	}
	professionals, err := loadDemo(ctx, 1, 4, s.catalog.Professional)
	if err != nil {
		return 0, err
	}
	services, err := loadDemo(ctx, 1, 6, s.catalog.Service)
	if err != nil {
		return 0, err
	}
	if len(clients) == 0 || len(professionals) == 0 || len(services) == 0 {
		return 0, nil
	}

	now := s.now().In(s.schedule.Location)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, s.schedule.Location)
	created := 0
	for offset := -6; offset <= 7; offset++ {
		day := today.AddDate(0, 0, offset)
		if s.schedule.closedOn(day.Weekday()) {
			continue
		}
		for professionalIndex, professional := range professionals {
			serviceIDs := demoServicesByProfessional[professional.ID]
			for slotIndex, hour := range demoHours {
				if (offset+professionalIndex+slotIndex+12)%3 == 0 {
					continue
				}
				service, ok := findService(services, serviceIDs, slotIndex)
				if !ok {
					continue
				}
				client := clients[(slotIndex*len(professionals)+professionalIndex+offset+60)%len(clients)]
				start := time.Date(day.Year(), day.Month(), day.Day(), hour, 0, 0, 0, s.schedule.Location)
				end := start.Add(time.Duration(service.DurationMinutes) * time.Minute)
				if s.schedule.validate(start, end) != "" {
					continue
				}
				appointment := &Appointment{
					ClientID:         client.ID,
					ClientName:       client.Name,
					ProfessionalID:   professional.ID,
					ProfessionalName: professional.Name,
					ServiceID:        service.ID,
					ServiceName:      service.Name,
					StartAt:          start,
					EndAt:            end,
					DurationMinutes:  service.DurationMinutes,
					Price:            service.Price,
					Status:           demoStatus(start, now, offset+professionalIndex+slotIndex),
				}
				if err := s.repo.Create(ctx, appointment); err != nil {
					return created, err
				}
				created++
			}
		}
	}
	return created, nil
}

func demoStatus(start, now time.Time, seed int) Status {
	if start.Before(now) {
		switch (seed + 20) % 7 {
		case 0:
			return StatusCancelled
		case 3:
			return StatusNoShow
		default:
			return StatusCompleted
		}
	}
	if (seed+20)%2 == 0 {
		return StatusConfirmed
	}
	return StatusScheduled
}

func findService(services []catalog.Service, preferred []int64, index int) (catalog.Service, bool) {
	for attempt := 0; attempt < len(preferred); attempt++ {
		id := preferred[(index+attempt)%len(preferred)]
		for _, service := range services {
			if service.ID == id && service.Active {
				return service, true
			}
		}
	}
	return catalog.Service{}, false
}

func loadDemo[T any](ctx context.Context, from, to int64, fetch func(context.Context, int64) (T, error)) ([]T, error) {
	items := make([]T, 0, to-from+1)
	for id := from; id <= to; id++ {
		item, err := fetch(ctx, id)
		if errors.Is(err, catalog.ErrNotFound) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("%w: %v", ErrCatalogUnavailable, err)
		}
		items = append(items, item)
	}
	return items, nil
}
