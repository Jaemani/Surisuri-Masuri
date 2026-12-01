import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { AccountDeletionStore, runDeletionWorker } from '../src/account-deletion-store.js';
import { DELETION_GRACE_MS } from '../src/account-deletion.js';
import { purgeExpiredRepairDisputes } from '../src/account-erasure-firebase.js';

const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const emulatorTest = enabled ? test : test.skip;
let app: App;
let db: Firestore;
beforeAll(() => { if (enabled) { app = initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-domain-command' }, `deletion-${randomUUID()}`); db = getFirestore(app); } });
afterAll(async () => { if (app) await deleteApp(app); });
describe('durable deletion transaction and worker', () => {
  emulatorTest('duplicate requests preserve exact deadline and competing claims produce one worker', async () => {
    const uid = `deletion-${randomUUID()}`;
    const store = new AccountDeletionStore(db);
    const now = Date.parse('2026-10-15T00:00:00Z');
    const results = await Promise.all([store.change(uid, 'request', now), store.change(uid, 'request', now + 1)]);
    expect(results[0]!.due_at_ms).toBe(results[1]!.due_at_ms);
    const due = results[0]!.due_at_ms;
    const claims = await Promise.all([store.claim(uid, due), store.claim(uid, due)]);
    expect(claims.filter(Boolean)).toHaveLength(1);
  });
  emulatorTest('cancellation prevents scheduled processing and does not affect another UID', async () => {
    const uid = `deletion-${randomUUID()}`; const other = `other-${randomUUID()}`;
    const store = new AccountDeletionStore(db); const now = Date.now();
    await store.change(uid, 'request', now); await store.change(other, 'request', now);
    await store.change(uid, 'cancel', now + 1);
    expect(await store.claim(uid, now + DELETION_GRACE_MS)).toBeNull();
    expect((await store.status(other))!.state).toBe('pending');
  });
  emulatorTest('personal erasure failure never removes Auth; retry completes in correct sequence', async () => {
    const uid = `deletion-${randomUUID()}`; const store = new AccountDeletionStore(db); const requestedAt = Date.now();
    await store.change(uid, 'request', requestedAt);
    const manifest = db.doc(`accountDeletionRequests/${uid}/erasurePlans/generation-1`);
    await manifest.set({ firebase_uid: uid, target_paths: ['private fixture path'] });
    const receipt = db.doc(`accountDeletionRequests/${uid}/exportErasure/generation-1`);
    await receipt.set({ firebase_uid: uid, generation: 1, synthetic: true });
    let time = requestedAt + DELETION_GRACE_MS;
    const events: string[] = [];
    // Restrict the emulator worker to this fixture, not previous tests' due rows.
    const scopedStore = { candidates: async () => [(await store.status(uid))!], claim: store.claim.bind(store), finish: store.finish.bind(store), assertLease: store.assertLease.bind(store) };
    await runDeletionWorker(scopedStore, async () => { throw new Error('PII incomplete'); }, () => time, async () => { events.push('auth'); });
    expect(events).toEqual([]);
    const failed = (await store.status(uid))!;
    expect(failed.state).toBe('failed');
    expect((await manifest.get()).exists).toBe(true);
    time = failed.retry_at_ms!;
    await runDeletionWorker(scopedStore, async (_, assertLease) => { await assertLease(); events.push('pii'); }, () => time, async () => { events.push('auth'); });
    expect(events).toEqual(['pii', 'auth']);
    expect(await store.status(uid)).toBeUndefined();
    expect((await manifest.get()).exists).toBe(false);
    expect((await receipt.get()).exists).toBe(false);
  });
  emulatorTest('three-month sweep removes expired minimum facts but preserves future and unrelated records', async () => {
    const now = Date.now();
    const expired = db.doc(`retainedRepairDisputes/${'b'.repeat(64)}`);
    const future = db.doc(`retainedRepairDisputes/${'c'.repeat(64)}`);
    const unrelated = db.doc('unrelatedTenant/x/records/private');
    await expired.set({ expires_at_ms: now - 1, schema_version: 1, billed_amount_krw: 1000 });
    await future.set({ expires_at_ms: now + 1, schema_version: 1, billed_amount_krw: 2000 });
    await unrelated.set({ expires_at_ms: now - 1 });
    expect(await purgeExpiredRepairDisputes(db, now)).toBe(1);
    expect((await expired.get()).exists).toBe(false);
    expect((await future.get()).exists).toBe(true);
    expect((await unrelated.get()).exists).toBe(true);
  });
});
