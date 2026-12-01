import { randomUUID, createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { PreciseLocationConsentStore, PRECISE_LOCATION_POLICY_VERSION } from '../src/precise-location-consent.js';
import { FirestoreDomainCommandStore } from '../src/firebase-store.js';
import type { ActorContext } from '../src/types.js';
const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const emulatorTest = enabled ? test : test.skip;
let app: App; let db: Firestore;
beforeAll(() => { if (enabled) { app = initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-domain-command' }, `consent-${randomUUID()}`); db = getFirestore(app); } });
afterAll(async () => { if (app) await deleteApp(app); });
async function seed() {
  const tenantId = `consent-${randomUUID()}`;
  const actor: ActorContext = { tenantId, uid: `user-${randomUUID()}`, roles: ['beneficiary'], personId: 'person-a', appId: 'app-a' };
  const tenant = db.doc(`tenants/${tenantId}`);
  await tenant.set({ tenant_id: tenantId, status: 'active', allowed_app_ids: ['app-a'] });
  await tenant.collection('people').doc('person-a').set({ tenant_id: tenantId, person_id: 'person-a' });
  await tenant.collection('memberships').doc(actor.uid).set({ tenant_id: tenantId, firebase_uid: actor.uid, person_id: 'person-a', status: 'active', roles: ['beneficiary'], valid_from: Timestamp.fromMillis(Date.now() - 1000) });
  return { actor, tenant, store: new PreciseLocationConsentStore(db) };
}
const command = { action: 'grant' as const, policyVersion: PRECISE_LOCATION_POLICY_VERSION };
describe('durable GPS opt-in', () => {
  emulatorTest('concurrent retries create one immutable revision; revoke blocks trip creation', async () => {
    const { actor, tenant, store } = await seed();
    const [first, replay] = await Promise.all([store.change(actor, command, 'grant-one'), store.change(actor, command, 'grant-one')]);
    expect(first).toEqual(replay); expect((await tenant.collection('consentRevisions').get()).size).toBe(1);
    const stateId = createHash('sha256').update('person-a\u001fprecise_location').digest('hex');
    expect((await tenant.collection('consentStates').doc(stateId).get()).data()).toMatchObject({ status: 'granted', current_revision_id: first.consent.revisionId });
    const secondExplicitStart = await store.change(actor, command, 'grant-next-manual-trip');
    expect(secondExplicitStart.consent.revisionId).toBe(first.consent.revisionId);
    expect((await tenant.collection('consentRevisions').get()).size).toBe(1);
    await expect(store.change(actor, { ...command, action: 'revoke' }, 'grant-one')).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await tenant.collection('devices').doc('device-a').set({ tenant_id: actor.tenantId, device_id: 'device-a' });
    await tenant.collection('deviceAssignments').doc('assignment-a').set({ tenant_id: actor.tenantId, assignment_id: 'assignment-a', assignment_type: 'primary_user', person_id: actor.personId, device_id: 'device-a', status: 'active', valid_from: Timestamp.fromMillis(Date.now() - 1000) });
    const trips = new FirestoreDomainCommandStore(db);
    await trips.registerAppInstallation({ actor, command: { installationId: 'installation-a' }, idempotencyKey: 'installation-one', bodyHash: 'installation' });
    const tripCommand = { deviceId: 'device-a', clientSessionId: 'session-a', installationId: 'installation-a', consentRevisionId: first.consent.revisionId, captureMode: 'foreground' as const };
    await expect(trips.startTelemetryTrip({ actor, command: tripCommand, idempotencyKey: 'trip-one', bodyHash: 'one' })).resolves.toMatchObject({ status: 'recording' });
    await store.change(actor, { ...command, action: 'revoke' }, 'revoke-one');
    expect((await tenant.collection('consentRevisions').doc(first.consent.revisionId).get()).data()?.status).toBe('granted');
    await expect(trips.startTelemetryTrip({ actor, command: { ...tripCommand, clientSessionId: 'session-b' }, idempotencyKey: 'trip-two', bodyHash: 'two' })).rejects.toMatchObject({ code: 'PRECISE_LOCATION_CONSENT_REQUIRED' });
    const regranted = await store.change(actor, command, 'grant-after-revoke');
    expect(regranted.consent.revisionId).not.toBe(first.consent.revisionId);
  });
  emulatorTest('rejects pending deletion, changed membership, and a different App Check app', async () => {
    const { actor, tenant, store } = await seed();
    await db.doc(`accountDeletionRequests/${actor.uid}`).set({ state: 'pending' });
    await expect(store.change(actor, command, 'deletion-one')).rejects.toMatchObject({ code: 'ACCOUNT_DELETION_PENDING' });
    await db.doc(`accountDeletionRequests/${actor.uid}`).delete();
    await tenant.collection('memberships').doc(actor.uid).update({ person_id: 'someone-else' });
    await expect(store.change(actor, command, 'membership-one')).rejects.toMatchObject({ code: 'BENEFICIARY_REQUIRED' });
    await tenant.collection('memberships').doc(actor.uid).update({ person_id: 'person-a' });
    await expect(store.change({ ...actor, appId: 'wrong-app' }, command, 'app-one')).rejects.toMatchObject({ code: 'BENEFICIARY_REQUIRED' });
    expect((await tenant.collection('consentRevisions').get()).empty).toBe(true);
  });
  emulatorTest('malformed or dangling current revision cannot be silently reused or replaced by grant', async () => {
    const { actor, tenant, store } = await seed();
    const first = await store.change(actor, command, 'first-grant');
    const stateId = createHash('sha256').update('person-a\u001fprecise_location').digest('hex');
    const state = tenant.collection('consentStates').doc(stateId);
    await state.update({ current_revision_id: 'missing-revision' });
    await expect(store.change(actor, command, 'dangling-grant')).rejects.toMatchObject({ code: 'CONSENT_STATE_INVALID' });
    await state.update({ current_revision_id: first.consent.revisionId });
    await tenant.collection('consentRevisions').doc(first.consent.revisionId).update({ person_id: 'someone-else' });
    await expect(store.change(actor, command, 'foreign-revision')).rejects.toMatchObject({ code: 'CONSENT_STATE_INVALID' });
    expect((await tenant.collection('consentRevisions').get()).size).toBe(1);
    // Revocation remains available to shut off a corrupt granted pointer.
    await expect(store.change(actor, { ...command, action: 'revoke' }, 'safe-revoke')).resolves.toMatchObject({ consent: { status: 'withdrawn' } });
  });
});
