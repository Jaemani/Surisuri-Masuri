package authorization

import (
	"errors"
	"testing"
	"time"

	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/ingest"
)

func TestWithdrawalBlocksAdmissionUntilExplicitCancellation(t *testing.T) {
	now := time.Date(2026, 10, 15, 0, 0, 0, 0, time.UTC)
	for _, state := range []string{"pending", "processing", "failed", "completed"} {
		t.Run(state, func(t *testing.T) {
			snapshot := validSnapshot(now)
			snapshot.AccountDeletionState = state
			if err := EvaluateSnapshot(validPrincipal(), validScope(now), snapshot, now); !errors.Is(err, ingest.ErrBatchUnauthorized) {
				t.Fatalf("withdrawal state %q must deny admission: %v", state, err)
			}
		})
	}
	for _, state := range []string{"", "cancelled"} {
		snapshot := validSnapshot(now)
		snapshot.AccountDeletionState = state
		if err := EvaluateSnapshot(validPrincipal(), validScope(now), snapshot, now); err != nil {
			t.Fatalf("state %q with otherwise valid authority: %v", state, err)
		}
	}
	snapshot := validSnapshot(now)
	snapshot.AccountDeletionState = "unknown"
	if err := EvaluateSnapshot(validPrincipal(), validScope(now), snapshot, now); !errors.Is(err, ErrSnapshotUnavailable) {
		t.Fatalf("malformed state must fail closed: %v", err)
	}
}
