package firebaseadapter

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/authorization"
	"github.com/Jaemani/Surisuri-Masuri/mobility-reliability-platform/services/telemetry-gateway/internal/ingest"
	"google.golang.org/api/impersonate"
	"google.golang.org/api/option"
)

// Explicitly opt-in read-only production diagnostic. Never reserves a receipt,
// uploads coordinates, prints identifiers, or commits a transaction.
func TestLiveReadonlyAuthorizationDiagnostic(t *testing.T) {
	if os.Getenv("SURISURI_LIVE_READONLY") != "1" {
		t.Skip("explicit live read-only opt-in required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	ts, err := impersonate.CredentialsTokenSource(ctx, impersonate.CredentialsConfig{TargetPrincipal: "surisuri-telemetry-runtime@soo-ri.iam.gserviceaccount.com", Scopes: []string{"https://www.googleapis.com/auth/datastore"}, Lifetime: 10 * time.Minute})
	if err != nil {
		t.Fatal("impersonation setup failed")
	}
	client, err := firestore.NewClient(ctx, "soo-ri", option.WithTokenSource(ts))
	if err != nil {
		t.Fatal("client setup failed")
	}
	defer client.Close()
	tenant := "019a0180-1a10-7ef1-8e01-000000000001"
	trips, err := client.Collection("tenants/"+tenant+"/trips").OrderBy("started_at", firestore.Desc).Limit(1).Documents(ctx).GetAll()
	if err != nil {
		t.Fatalf("latest trip read: %v", err)
	}
	if len(trips) != 1 {
		t.Fatal("no trip")
	}
	var trip firestoreTrip
	if err = trips[0].DataTo(&trip); err != nil {
		t.Fatalf("trip schema: %v", err)
	}
	var installation firestoreInstallation
	doc, err := client.Doc("tenants/" + tenant + "/appInstallations/" + trip.InstallationID).Get(ctx)
	if err != nil {
		t.Fatal("installation read failed")
	}
	if err = doc.DataTo(&installation); err != nil {
		t.Fatalf("installation schema: %v", err)
	}
	principal := ingest.Principal{FirebaseUID: installation.FirebaseUID, AppID: installation.AppID}
	// Metadata-only representative capture time; never an ingested coordinate.
	scope := ingest.BatchScope{TenantID: tenant, DeviceID: trip.DeviceID, TripID: trip.TripID, ClientSessionID: trip.ClientSessionID, InstallationID: trip.InstallationID, ConsentRevisionID: trip.ConsentRevisionID, FirstCapturedAt: trip.StartedAt.Add(time.Second), LastCapturedAt: trip.StartedAt.Add(time.Second), ExpectedSampleCount: 1}
	abort := errors.New("intentional read-only rollback")
	err = client.RunTransaction(ctx, func(c context.Context, tx *firestore.Transaction) error {
		paths, e := primaryAuthorizationPaths(principal, scope)
		if e != nil {
			t.Error("primary paths invalid")
			return abort
		}
		adapter := firestoreAdmissionTransaction{client: client, transaction: tx}
		docs, e := adapter.readExact(c, paths)
		if e != nil {
			t.Errorf("primary reads: %v", e)
			return abort
		}
		for i, dst := range []any{&firestoreTenant{}, &firestoreMembership{}, &firestoreInstallation{}, &firestoreTrip{}, &firestoreConsentRevision{}} {
			if e = docs[i].DataTo(dst); e != nil {
				t.Errorf("primary schema index%d: %v", i, e)
				return abort
			}
		}
		readTime, e := coherentSnapshotReadTime(docs)
		if e != nil {
			t.Errorf("primary read time: %v", e)
			return abort
		}
		t.Logf("primary read count=%d clock delta=%s", len(docs), time.Since(readTime))
		result, e := adapter.LoadAuthorization(c, principal, scope)
		if e != nil {
			t.Errorf("production LoadAuthorization: %v", e)
			return abort
		}
		t.Logf("production LoadAuthorization passed; read age=%s", time.Since(result.ReadTime))
		if e = authorization.EvaluateSnapshot(principal, scope, result.Snapshot, time.Now()); e != nil {
			t.Errorf("production EvaluateSnapshot: %v; assignment_type_missing=%v", e, result.Snapshot.Assignment.AssignmentType == "")
			if result.Snapshot.Assignment.AssignmentType == "" {
				result.Snapshot.Assignment.AssignmentType = "primary_user"
				if fixed := authorization.EvaluateSnapshot(principal, scope, result.Snapshot, time.Now()); fixed != nil {
					t.Logf("in-memory assignment_type correction still fails: %v", fixed)
				} else {
					t.Log("in-memory assignment_type correction passes; no database writes")
				}
			}
		} else {
			t.Log("production EvaluateSnapshot passed")
		}
		return abort
	})
	if !errors.Is(err, abort) {
		t.Fatalf("read-only transaction: %v", err)
	}
}
