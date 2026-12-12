package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"orvalho/scheduling/internal/appointment"
)

type apiError struct {
	Timestamp time.Time         `json:"timestamp"`
	Status    int               `json:"status"`
	Error     string            `json:"error"`
	Message   string            `json:"message"`
	Path      string            `json:"path"`
	Fields    map[string]string `json:"fields,omitempty"`
}

type pageResponse[T any] struct {
	Content       []T `json:"content"`
	Page          int `json:"page"`
	Size          int `json:"size"`
	TotalElements int `json:"totalElements"`
	TotalPages    int `json:"totalPages"`
}

type badRequestError struct {
	message string
	fields  map[string]string
}

func (e *badRequestError) Error() string {
	return e.message
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if body != nil {
		_ = json.NewEncoder(w).Encode(body)
	}
}

func writeError(w http.ResponseWriter, r *http.Request, logger *slog.Logger, err error) {
	var validation *appointment.ValidationError
	var conflict *appointment.ConflictError
	var badRequest *badRequestError
	switch {
	case errors.As(err, &validation):
		respond(w, r, http.StatusBadRequest, "Dados invalidos", validation.Fields)
	case errors.As(err, &badRequest):
		respond(w, r, http.StatusBadRequest, badRequest.message, badRequest.fields)
	case errors.As(err, &conflict):
		respond(w, r, http.StatusConflict, conflict.Message, nil)
	case errors.Is(err, appointment.ErrNotFound):
		respond(w, r, http.StatusNotFound, "Agendamento nao encontrado", nil)
	case errors.Is(err, appointment.ErrCatalogUnavailable):
		logger.Warn("catalogo indisponivel", "error", err, "path", r.URL.Path)
		respond(w, r, http.StatusServiceUnavailable, appointment.ErrCatalogUnavailable.Error(), nil)
	default:
		logger.Error("erro inesperado", "error", err, "method", r.Method, "path", r.URL.Path)
		respond(w, r, http.StatusInternalServerError, "Erro interno do servidor", nil)
	}
}

func respond(w http.ResponseWriter, r *http.Request, status int, message string, fields map[string]string) {
	writeJSON(w, status, apiError{
		Timestamp: time.Now().UTC(),
		Status:    status,
		Error:     http.StatusText(status),
		Message:   message,
		Path:      r.URL.Path,
		Fields:    fields,
	})
}
