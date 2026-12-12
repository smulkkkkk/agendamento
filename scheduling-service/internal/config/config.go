package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"
)

type Config struct {
	Port           string
	DatabasePath   string
	CatalogURL     string
	Location       *time.Location
	OpenHour       int
	CloseHour      int
	SlotMinutes    int
	AllowedOrigins []string
	SeedDemo       bool
}

func Load() (Config, error) {
	location, err := time.LoadLocation(env("TIMEZONE", "America/Sao_Paulo"))
	if err != nil {
		return Config{}, fmt.Errorf("timezone invalido: %w", err)
	}
	openHour, err := intEnv("OPEN_HOUR", 8)
	if err != nil {
		return Config{}, err
	}
	closeHour, err := intEnv("CLOSE_HOUR", 18)
	if err != nil {
		return Config{}, err
	}
	slotMinutes, err := intEnv("SLOT_MINUTES", 30)
	if err != nil {
		return Config{}, err
	}
	if openHour < 0 || closeHour > 24 || openHour >= closeHour {
		return Config{}, fmt.Errorf("expediente invalido: %d as %d", openHour, closeHour)
	}
	if slotMinutes < 5 || slotMinutes > 240 {
		return Config{}, fmt.Errorf("intervalo de horarios invalido: %d", slotMinutes)
	}
	return Config{
		Port:           env("PORT", "8082"),
		DatabasePath:   env("DATABASE_PATH", "data/scheduling.db"),
		CatalogURL:     strings.TrimRight(env("CATALOG_URL", "http://localhost:8081"), "/"),
		Location:       location,
		OpenHour:       openHour,
		CloseHour:      closeHour,
		SlotMinutes:    slotMinutes,
		AllowedOrigins: strings.Split(env("CORS_ORIGINS", "http://localhost:5173"), ","),
		SeedDemo:       env("SEED_ENABLED", "true") == "true",
	}, nil
}

func env(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok && strings.TrimSpace(value) != "" {
		return strings.TrimSpace(value)
	}
	return fallback
}

func intEnv(key string, fallback int) (int, error) {
	raw := env(key, "")
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.Atoi(raw)
	if err != nil {
		return 0, fmt.Errorf("%s deve ser numerico: %w", key, err)
	}
	return value, nil
}
