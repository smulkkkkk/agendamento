package appointment

import (
	"strings"
	"time"
)

const (
	DateTimeLayout = "2006-01-02T15:04:05"
	DateLayout     = "2006-01-02"
	shortLayout    = "2006-01-02T15:04"
)

type Status string

const (
	StatusScheduled Status = "SCHEDULED"
	StatusConfirmed Status = "CONFIRMED"
	StatusCompleted Status = "COMPLETED"
	StatusCancelled Status = "CANCELLED"
	StatusNoShow    Status = "NO_SHOW"
)

var allStatuses = []Status{StatusScheduled, StatusConfirmed, StatusCompleted, StatusCancelled, StatusNoShow}

var statusLabels = map[Status]string{
	StatusScheduled: "Agendado",
	StatusConfirmed: "Confirmado",
	StatusCompleted: "Concluido",
	StatusCancelled: "Cancelado",
	StatusNoShow:    "Nao compareceu",
}

var transitions = map[Status][]Status{
	StatusScheduled: {StatusConfirmed, StatusCompleted, StatusCancelled, StatusNoShow},
	StatusConfirmed: {StatusCompleted, StatusCancelled, StatusNoShow},
}

func ParseStatus(raw string) (Status, bool) {
	candidate := Status(strings.ToUpper(strings.TrimSpace(raw)))
	for _, status := range allStatuses {
		if status == candidate {
			return status, true
		}
	}
	return "", false
}

func (s Status) Label() string {
	return statusLabels[s]
}

func (s Status) Editable() bool {
	return s == StatusScheduled || s == StatusConfirmed
}

func (s Status) CanTransitionTo(next Status) bool {
	for _, allowed := range transitions[s] {
		if allowed == next {
			return true
		}
	}
	return false
}

type Appointment struct {
	ID               int64
	ClientID         int64
	ClientName       string
	ProfessionalID   int64
	ProfessionalName string
	ServiceID        int64
	ServiceName      string
	StartAt          time.Time
	EndAt            time.Time
	DurationMinutes  int
	Price            float64
	Status           Status
	Notes            string
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

type Input struct {
	ClientID       int64  `json:"clientId"`
	ProfessionalID int64  `json:"professionalId"`
	ServiceID      int64  `json:"serviceId"`
	StartAt        string `json:"startAt"`
	Notes          string `json:"notes"`
}

type Filter struct {
	From           time.Time
	To             time.Time
	ProfessionalID int64
	ClientID       int64
	Status         Status
	Search         string
	Page           int
	Size           int
}

type Slot struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

type Stats struct {
	Today                    int     `json:"today"`
	Upcoming                 int     `json:"upcoming"`
	CompletedThisMonth       int     `json:"completedThisMonth"`
	CancelledThisMonth       int     `json:"cancelledThisMonth"`
	NoShowThisMonth          int     `json:"noShowThisMonth"`
	RevenueThisMonth         float64 `json:"revenueThisMonth"`
	ExpectedRevenueThisMonth float64 `json:"expectedRevenueThisMonth"`
}

type StatsPeriod struct {
	Now        time.Time
	DayStart   time.Time
	DayEnd     time.Time
	MonthStart time.Time
	MonthEnd   time.Time
}

func ParseDateTime(raw string, location *time.Location) (time.Time, error) {
	value := strings.TrimSpace(raw)
	if parsed, err := time.ParseInLocation(DateTimeLayout, value, location); err == nil {
		return parsed, nil
	}
	return time.ParseInLocation(shortLayout, value, location)
}
