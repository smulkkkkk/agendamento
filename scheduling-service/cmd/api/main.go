package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"orvalho/scheduling/internal/appointment"
	"orvalho/scheduling/internal/catalog"
	"orvalho/scheduling/internal/config"
	"orvalho/scheduling/internal/database"
	"orvalho/scheduling/internal/httpapi"
)

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	if err := run(logger); err != nil {
		logger.Error("falha ao iniciar o servico", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := database.Open(ctx, cfg.DatabasePath)
	if err != nil {
		return err
	}
	defer db.Close()

	repository := appointment.NewSQLiteRepository(db, cfg.Location)
	catalogClient := catalog.NewHTTPClient(cfg.CatalogURL)
	schedule := appointment.Schedule{
		Location:    cfg.Location,
		OpenHour:    cfg.OpenHour,
		CloseHour:   cfg.CloseHour,
		SlotMinutes: cfg.SlotMinutes,
		ClosedDays:  []time.Weekday{time.Sunday},
	}
	service := appointment.NewService(repository, catalogClient, schedule)

	if cfg.SeedDemo {
		go seedWithRetry(ctx, service, logger)
	}

	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           httpapi.NewRouter(service, cfg.AllowedOrigins, logger),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		logger.Info("scheduling-service iniciado", "port", cfg.Port, "catalog", cfg.CatalogURL)
		serverErrors <- server.ListenAndServe()
	}()

	select {
	case err := <-serverErrors:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		logger.Info("encerrando scheduling-service")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			return err
		}
	}
	return nil
}

func seedWithRetry(ctx context.Context, service *appointment.Service, logger *slog.Logger) {
	for attempt := 1; attempt <= 30; attempt++ {
		created, err := service.SeedDemo(ctx)
		if err == nil {
			if created > 0 {
				logger.Info("agendamentos de demonstracao criados", "total", created)
			}
			return
		}
		if !errors.Is(err, appointment.ErrCatalogUnavailable) {
			logger.Error("falha ao criar dados de demonstracao", "error", err)
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
	logger.Warn("catalogo indisponivel, dados de demonstracao nao foram criados")
}
