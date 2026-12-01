package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/storage"

	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/firebaseadapter"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/gcsadapter"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/httpapi"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/identity"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/ingest"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	projectID := strings.TrimSpace(os.Getenv("GOOGLE_CLOUD_PROJECT"))
	bucketName := strings.TrimSpace(os.Getenv("TELEMETRY_BUCKET"))
	allowedAppIDs := splitNonEmpty(os.Getenv("ALLOWED_FIREBASE_APP_IDS"))
	if projectID == "" || bucketName == "" || len(allowedAppIDs) == 0 {
		logger.Error("server_configuration_invalid", "error_code", "required_environment_missing")
		os.Exit(1)
	}

	processContext, cancelProcess := context.WithCancel(context.Background())
	defer cancelProcess()
	idTokens, appCheckTokens, err := firebaseadapter.NewProductionTokenVerifiers(processContext, projectID)
	if err != nil {
		logger.Error("firebase_verifier_initialization_failed", "error_code", "firebase_verifier")
		os.Exit(1)
	}
	verifier, err := firebaseadapter.NewTokenPrincipalVerifier(idTokens, appCheckTokens, allowedAppIDs)
	if err != nil {
		logger.Error("principal_verifier_initialization_failed", "error_code", "principal_verifier")
		os.Exit(1)
	}
	firestoreClient, err := firestore.NewClient(processContext, projectID)
	if err != nil {
		logger.Error("firestore_initialization_failed", "error_code", "firestore")
		os.Exit(1)
	}
	defer firestoreClient.Close()
	admissions, err := firebaseadapter.NewFirestoreAdmissionStore(firestoreClient, 10*time.Second, time.Now)
	if err != nil {
		logger.Error("admission_store_initialization_failed", "error_code", "admission_store")
		os.Exit(1)
	}
	storageClient, err := storage.NewClient(processContext)
	if err != nil {
		logger.Error("storage_initialization_failed", "error_code", "storage")
		os.Exit(1)
	}
	defer storageClient.Close()
	artifacts, err := gcsadapter.NewArtifactStore(storageClient.Bucket(bucketName))
	if err != nil {
		logger.Error("artifact_store_initialization_failed", "error_code", "artifact_store")
		os.Exit(1)
	}
	ids := identity.NewUUIDv7Generator(nil, nil)
	ingestor, err := ingest.NewService(admissions, artifacts, ids, ids, time.Now)
	if err != nil {
		logger.Error("ingest_service_initialization_failed", "error_code", "ingest_service")
		os.Exit(1)
	}
	api := httpapi.NewAPI(verifier, ingestor)
	server := &http.Server{
		Addr:              ":" + port,
		Handler:           api.Routes(),
		MaxHeaderBytes:    64 * 1024,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdownSignal, stop := signal.NotifyContext(
		context.Background(),
		syscall.SIGINT,
		syscall.SIGTERM,
	)
	defer stop()

	go func() {
		<-shutdownSignal.Done()
		shutdownContext, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownContext); err != nil {
			logger.Error("server_shutdown_failed", "error_code", "shutdown")
		}
	}()

	logger.Info("server_started", "port", port, "ingest_configured", true)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		logger.Error("server_failed", "error_code", "listen")
		os.Exit(1)
	}
}

func splitNonEmpty(value string) []string {
	parts := strings.Split(value, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		if normalized := strings.TrimSpace(part); normalized != "" {
			result = append(result, normalized)
		}
	}
	return result
}
