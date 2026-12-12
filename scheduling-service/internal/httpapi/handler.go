package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"orvalho/scheduling/internal/appointment"
)

const maxBodyBytes = 1 << 20

type appointmentResponse struct {
	ID               int64              `json:"id"`
	ClientID         int64              `json:"clientId"`
	ClientName       string             `json:"clientName"`
	ProfessionalID   int64              `json:"professionalId"`
	ProfessionalName string             `json:"professionalName"`
	ServiceID        int64              `json:"serviceId"`
	ServiceName      string             `json:"serviceName"`
	StartAt          string             `json:"startAt"`
	EndAt            string             `json:"endAt"`
	DurationMinutes  int                `json:"durationMinutes"`
	Price            float64            `json:"price"`
	Status           appointment.Status `json:"status"`
	StatusLabel      string             `json:"statusLabel"`
	Notes            string             `json:"notes"`
	CreatedAt        time.Time          `json:"createdAt"`
	UpdatedAt        time.Time          `json:"updatedAt"`
}

type statusRequest struct {
	Status string `json:"status"`
}

type Handler struct {
	service *appointment.Service
	logger  *slog.Logger
}

func NewRouter(service *appointment.Service, allowedOrigins []string, logger *slog.Logger) http.Handler {
	h := &Handler{service: service, logger: logger}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", h.health)
	mux.HandleFunc("GET /api/appointments", h.list)
	mux.HandleFunc("GET /api/appointments/stats", h.stats)
	mux.HandleFunc("GET /api/appointments/{id}", h.get)
	mux.HandleFunc("POST /api/appointments", h.create)
	mux.HandleFunc("PUT /api/appointments/{id}", h.update)
	mux.HandleFunc("PATCH /api/appointments/{id}/status", h.changeStatus)
	mux.HandleFunc("DELETE /api/appointments/{id}", h.delete)
	mux.HandleFunc("GET /api/availability", h.availability)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		respond(w, r, http.StatusNotFound, "Recurso nao encontrado", nil)
	})
	return chain(mux, recoverer(logger), requestLogger(logger), cors(allowedOrigins))
}

func (h *Handler) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "UP"})
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	filter, err := h.parseFilter(r)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	items, total, err := h.service.List(r.Context(), filter)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	size := filter.Size
	content := make([]appointmentResponse, 0, len(items))
	for i := range items {
		content = append(content, toResponse(&items[i]))
	}
	writeJSON(w, http.StatusOK, pageResponse[appointmentResponse]{
		Content:       content,
		Page:          filter.Page,
		Size:          size,
		TotalElements: total,
		TotalPages:    (total + size - 1) / size,
	})
}

func (h *Handler) stats(w http.ResponseWriter, r *http.Request) {
	stats, err := h.service.Stats(r.Context())
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	item, err := h.service.Get(r.Context(), id)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, toResponse(item))
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var input appointment.Input
	if err := decode(r, &input); err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	item, err := h.service.Create(r.Context(), input)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	w.Header().Set("Location", "/api/appointments/"+strconv.FormatInt(item.ID, 10))
	writeJSON(w, http.StatusCreated, toResponse(item))
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	var input appointment.Input
	if err := decode(r, &input); err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	item, err := h.service.Update(r.Context(), id, input)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, toResponse(item))
}

func (h *Handler) changeStatus(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	var body statusRequest
	if err := decode(r, &body); err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	item, err := h.service.ChangeStatus(r.Context(), id, body.Status)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, toResponse(item))
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	if err := h.service.Delete(r.Context(), id); err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) availability(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	professionalID, err := optionalID(query.Get("professionalId"), "professionalId")
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	serviceID, err := optionalID(query.Get("serviceId"), "serviceId")
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	excludeID, err := optionalID(query.Get("excludeId"), "excludeId")
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	slots, err := h.service.Availability(r.Context(), professionalID, serviceID, query.Get("date"), excludeID)
	if err != nil {
		writeError(w, r, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, slots)
}

func (h *Handler) parseFilter(r *http.Request) (appointment.Filter, error) {
	query := r.URL.Query()
	location := h.service.Location()
	filter := appointment.Filter{Search: query.Get("search")}
	fields := map[string]string{}

	if date := query.Get("date"); date != "" {
		day, err := time.ParseInLocation(appointment.DateLayout, date, location)
		if err != nil {
			fields["date"] = "Data invalida"
		} else {
			filter.From = day
			filter.To = day.AddDate(0, 0, 1)
		}
	}
	if from := query.Get("from"); from != "" {
		day, err := time.ParseInLocation(appointment.DateLayout, from, location)
		if err != nil {
			fields["from"] = "Data inicial invalida"
		} else {
			filter.From = day
		}
	}
	if to := query.Get("to"); to != "" {
		day, err := time.ParseInLocation(appointment.DateLayout, to, location)
		if err != nil {
			fields["to"] = "Data final invalida"
		} else {
			filter.To = day.AddDate(0, 0, 1)
		}
	}
	if raw := query.Get("status"); raw != "" {
		status, ok := appointment.ParseStatus(raw)
		if !ok {
			fields["status"] = "Status invalido"
		}
		filter.Status = status
	}
	var err error
	if filter.ProfessionalID, err = optionalID(query.Get("professionalId"), "professionalId"); err != nil {
		fields["professionalId"] = "Profissional invalido"
	}
	if filter.ClientID, err = optionalID(query.Get("clientId"), "clientId"); err != nil {
		fields["clientId"] = "Cliente invalido"
	}
	if filter.Page, err = optionalInt(query.Get("page"), 0); err != nil || filter.Page < 0 {
		fields["page"] = "Pagina invalida"
	}
	if filter.Size, err = optionalInt(query.Get("size"), 20); err != nil || filter.Size < 1 {
		fields["size"] = "Tamanho de pagina invalido"
	}
	filter.Size = min(filter.Size, 100)
	if len(fields) > 0 {
		return filter, &badRequestError{message: "Parametros invalidos", fields: fields}
	}
	return filter, nil
}

func toResponse(a *appointment.Appointment) appointmentResponse {
	return appointmentResponse{
		ID:               a.ID,
		ClientID:         a.ClientID,
		ClientName:       a.ClientName,
		ProfessionalID:   a.ProfessionalID,
		ProfessionalName: a.ProfessionalName,
		ServiceID:        a.ServiceID,
		ServiceName:      a.ServiceName,
		StartAt:          a.StartAt.Format(appointment.DateTimeLayout),
		EndAt:            a.EndAt.Format(appointment.DateTimeLayout),
		DurationMinutes:  a.DurationMinutes,
		Price:            a.Price,
		Status:           a.Status,
		StatusLabel:      a.Status.Label(),
		Notes:            a.Notes,
		CreatedAt:        a.CreatedAt,
		UpdatedAt:        a.UpdatedAt,
	}
}

func decode(r *http.Request, target any) error {
	body := http.MaxBytesReader(nil, r.Body, maxBodyBytes)
	decoder := json.NewDecoder(body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		if errors.Is(err, io.EOF) {
			return &badRequestError{message: "Corpo da requisicao vazio"}
		}
		return &badRequestError{message: "Corpo da requisicao invalido"}
	}
	return nil
}

func pathID(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return 0, &badRequestError{message: "Identificador invalido"}
	}
	return id, nil
}

func optionalID(raw, field string) (int64, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0, nil
	}
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id < 0 {
		return 0, &badRequestError{message: "Parametro invalido: " + field}
	}
	return id, nil
}

func optionalInt(raw string, fallback int) (int, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return fallback, nil
	}
	return strconv.Atoi(raw)
}
