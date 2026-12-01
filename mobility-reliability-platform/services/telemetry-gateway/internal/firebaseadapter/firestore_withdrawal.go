package firebaseadapter

import (
	"context"

	"cloud.google.com/go/firestore"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/authorization"
)

type firestoreWithdrawal struct {
	SchemaVersion int64  `firestore:"schema_version"`
	FirebaseUID   string `firestore:"firebase_uid"`
	State         string `firestore:"state"`
}

// getAll is the same reader as the caller's admission transaction. The optional
// document must be read inside that transaction so a concurrently-created
// withdrawal request conflicts with receipt reservation, rather than racing it.
func readWithdrawalState(ctx context.Context, client *firestore.Client, getAll getAllDocuments, uid string) (string, error) {
	if client == nil || getAll == nil || !safeFirestoreSegment(uid, 128) {
		return "", authorization.ErrSnapshotUnavailable
	}
	docs, err := getAll(ctx, []*firestore.DocumentRef{client.Doc("accountDeletionRequests/" + uid)})
	if err != nil {
		return "", mapSnapshotReadError(ctx, err)
	}
	if len(docs) != 1 || docs[0] == nil {
		return "", authorization.ErrSnapshotUnavailable
	}
	if !docs[0].Exists() {
		return "", nil
	}
	var record firestoreWithdrawal
	if err := docs[0].DataTo(&record); err != nil {
		return "", authorization.ErrSnapshotUnavailable
	}
	return withdrawalState(uid, record)
}

func withdrawalState(uid string, record firestoreWithdrawal) (string, error) {
	if record.SchemaVersion != 1 || record.FirebaseUID != uid {
		return "", authorization.ErrSnapshotUnavailable
	}
	switch record.State {
	case "pending", "processing", "failed", "completed", "cancelled":
		return record.State, nil
	default:
		return "", authorization.ErrSnapshotUnavailable
	}
}
