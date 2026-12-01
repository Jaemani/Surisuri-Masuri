package firebaseadapter

import "testing"

func TestWithdrawalStateRequiresExactSelfIdentityAndKnownSchema(t *testing.T) {
	for _, state := range []string{"pending", "processing", "failed", "completed", "cancelled"} {
		got, err := withdrawalState("self", firestoreWithdrawal{SchemaVersion: 1, FirebaseUID: "self", State: state})
		if err != nil || got != state {
			t.Fatalf("valid state %q: %q %v", state, got, err)
		}
	}
	for _, record := range []firestoreWithdrawal{
		{SchemaVersion: 1, FirebaseUID: "other", State: "cancelled"},
		{SchemaVersion: 2, FirebaseUID: "self", State: "cancelled"},
		{SchemaVersion: 1, FirebaseUID: "self", State: ""},
		{SchemaVersion: 1, FirebaseUID: "self", State: "unknown"},
	} {
		if _, err := withdrawalState("self", record); err == nil {
			t.Fatal("unknown identity, state, or schema must fail closed")
		}
	}
}
