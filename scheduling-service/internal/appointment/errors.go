package appointment

import "errors"

var (
	ErrNotFound           = errors.New("agendamento nao encontrado")
	ErrCatalogUnavailable = errors.New("servico de cadastros indisponivel no momento")
)

type ValidationError struct {
	Fields map[string]string
}

func (e *ValidationError) Error() string {
	return "dados invalidos"
}

type ConflictError struct {
	Message string
}

func (e *ConflictError) Error() string {
	return e.Message
}

func fieldError(field, message string) error {
	return &ValidationError{Fields: map[string]string{field: message}}
}
