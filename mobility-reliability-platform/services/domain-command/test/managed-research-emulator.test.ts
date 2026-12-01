import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { initializeApp, deleteApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { eraseManagedResearchExport, verifyManagedResearchReceipt, researchAliasHash } from '../src/managed-research-erasure.js';
import { ledgerSha256 } from '../../../scripts/local-repair-export-erasure.mjs';
import type { DeletionRequest } from '../src/account-deletion.js';
import { managedFixture } from './managed-research-fixture.js';
import { AccountDeletionStore, runDeletionWorker } from '../src/account-deletion-store.js';
import { DELETION_GRACE_MS } from '../src/account-deletion.js';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT ?? 'demo-domain-command';
if (host && (!/^127\.0\.0\.1:\d+$/.test(host) || !project.startsWith('demo-'))) throw new Error('Synthetic emulator only');
const emulatorTest = host ? test : test.skip;
let app: App; let db: Firestore;
beforeAll(() => { if (host) { app = initializeApp({ projectId: project }, `managed-${randomUUID()}`); db = getFirestore(app); } });
afterAll(async () => { if (app) await deleteApp(app); });
function request(uid = 'synthetic-user-a'): DeletionRequest {
  return { schema_version: 1, firebase_uid: uid, generation: 1, state: 'processing', requested_at_ms: 1, due_at_ms: 2, repair_retention_until_ms: 3, updated_at_ms: 1, attempts: 1, lease_id: 'synthetic-lease', lease_until_ms: Date.now() + 60_000 };
}
async function seed() {
  const fixture = managedFixture(); const req = request();
  await db.doc('managedResearchExports/active').set(fixture.state);
  await db.recursiveDelete(db.doc(`accountDeletionRequests/${req.firebase_uid}`));
  await db.doc(`accountDeletionRequests/${req.firebase_uid}`).set(req);
  return { ...fixture, req };
}
emulatorTest('durable transaction receipt binds UID/generation/aliases; missing and malformed receipts reject', async () => {
  const { scope, req } = await seed();
  await expect(verifyManagedResearchReceipt(db, req, scope)).rejects.toThrow();
  await eraseManagedResearchExport(db, req, scope, async () => {});
  await expect(verifyManagedResearchReceipt(db, req, scope)).resolves.toBeUndefined();
  const ref = db.doc(`accountDeletionRequests/${req.firebase_uid}/exportErasure/generation-1`);
  const original = (await ref.get()).data()!;
  for (const patch of [{ firebase_uid: 'foreign' }, { generation: 2 }, { alias_inventory_hash: 'f'.repeat(64) }, { inventory_version: 'f'.repeat(64) }, { managed_artifacts_invalidated: false }]) {
    await ref.set({ ...original, ...patch });
    await expect(verifyManagedResearchReceipt(db, req, scope)).rejects.toThrow();
  }
  await ref.set(original);
  const stateRef = db.doc('managedResearchExports/active'); const state = (await stateRef.get()).data()!;
  const empty = { schemaVersion: 'local-repair-erasure-exclusions.v1', deviceGroups: [], eventKeys: [], requestDigests: [] };
  await stateRef.update({ exclusions: empty, 'manifest.erasureLedgerSha256': ledgerSha256(empty as Parameters<typeof ledgerSha256>[0]) });
  await expect(verifyManagedResearchReceipt(db, req, scope)).rejects.toThrow();
});
emulatorTest('concurrent subject transactions retry without resurrecting rows or wiping unrelated artifact lineage', async () => {
  const { scope, req } = await seed(); const second = request('synthetic-user-b');
  await db.doc(`accountDeletionRequests/${second.firebase_uid}`).set(second);
  await db.doc(`accountDeletionRequests/${second.firebase_uid}/exportErasure/generation-1`).delete();
  const body = { schema_version: 1 as const, firebase_uid: second.firebase_uid, generation: 1, legacy_device_ids: ['device-b'], legacy_repair_ids: ['repair-b'] };
  const otherScope = { ...body, alias_inventory_hash: researchAliasHash(body) };
  await Promise.all([eraseManagedResearchExport(db, req, scope, async () => {}), eraseManagedResearchExport(db, second, otherScope, async () => {})]);
  const state = (await db.doc('managedResearchExports/active').get()).data()!;
  expect(JSON.parse(state.dataset_json).rows).toEqual([]);
  expect(state.exclusions.requestDigests).toHaveLength(2);
  expect(state.artifacts.unrelated.status).toBe('active');
  await verifyManagedResearchReceipt(db, req, scope); await verifyManagedResearchReceipt(db, second, otherScope);
});
emulatorTest('unmanaged state and lost lease prevent any dataset mutation', async () => {
  const { state, scope, req } = await seed();
  await db.doc('managedResearchExports/active').update({ 'inventory.unmanaged_copies_cleared': false });
  await expect(eraseManagedResearchExport(db, req, scope, async () => {})).rejects.toThrow();
  expect((await db.doc('managedResearchExports/active').get()).data()!.dataset_json).toBe(state.dataset_json);
  await db.doc('managedResearchExports/active').set(state);
  await db.doc(`accountDeletionRequests/${req.firebase_uid}`).update({ lease_id: 'foreign-lease' });
  await expect(eraseManagedResearchExport(db, req, scope, async () => {})).rejects.toThrow();
});
emulatorTest('isolated full worker fixture cancels, rerequests, blocks unsafe export then retries before Auth and removes UID-bound receipts', async () => {
  const { state } = managedFixture(); const uid = `synthetic-lifecycle-${randomUUID()}`;
  const store = new AccountDeletionStore(db); const requestedAt = Date.now() - DELETION_GRACE_MS - 60_000;
  const first = await store.change(uid, 'request', requestedAt);
  expect((await store.change(uid, 'request', requestedAt + 1)).due_at_ms).toBe(first.due_at_ms);
  await store.change(uid, 'cancel', requestedAt + 2);
  expect(await store.claim(uid, first.due_at_ms)).toBeNull();
  const second = await store.change(uid, 'request', requestedAt + 3); expect(second.generation).toBe(2);
  const fixtureScopeBody = { schema_version: 1 as const, firebase_uid: uid, generation: 2, legacy_device_ids: ['device-a'], legacy_repair_ids: ['repair-a'] };
  const scope = { ...fixtureScopeBody, alias_inventory_hash: researchAliasHash(fixtureScopeBody) };
  const profile = db.doc(`tenants/synthetic-lifecycle/privatePeople/${uid}`);
  const unrelated = db.doc(`tenants/synthetic-other/privatePeople/${uid}`);
  await profile.set({ synthetic: true }); await unrelated.set({ synthetic: true });
  const plan = db.doc(`accountDeletionRequests/${uid}/erasurePlans/generation-2`);
  await plan.set({ schema_version: 1, firebase_uid: uid, generation: 2, researchExportScope: scope });
  await db.doc('managedResearchExports/active').set({ ...state, status: 'staged' });
  let time = second.due_at_ms; const events: string[] = [];
  const scoped = { candidates: async () => [(await store.status(uid))!], claim: store.claim.bind(store), finish: store.finish.bind(store), assertLease: store.assertLease.bind(store) };
  const erase = async (record: DeletionRequest, lease: () => Promise<void>) => {
    const savedScope = (await plan.get()).data()!.researchExportScope;
    await eraseManagedResearchExport(db, record, savedScope, lease);
    await verifyManagedResearchReceipt(db, record, savedScope);
    events.push('managed'); await profile.delete(); events.push('personal');
  };
  const eraseAuth = async (target: string) => {
    expect(target).toBe(uid); expect((await profile.get()).exists).toBe(false);
    expect((await unrelated.get()).exists).toBe(true);
    expect((await db.doc(`accountDeletionRequests/${uid}/exportErasure/generation-2`).get()).exists).toBe(true);
    events.push('auth-stub'); // No Firebase Auth provider is called by this fixture.
  };
  expect(await runDeletionWorker(scoped, erase, () => time, eraseAuth)).toEqual({ completed: 0, failed: 1 });
  expect(events).toEqual([]); expect((await profile.get()).exists).toBe(true); expect((await plan.get()).exists).toBe(true);
  const failed = (await store.status(uid))!; expect(failed.state).toBe('failed');
  await db.doc('managedResearchExports/active').set(state); time = failed.retry_at_ms!;
  expect(await runDeletionWorker(scoped, erase, () => time, eraseAuth)).toEqual({ completed: 1, failed: 0 });
  expect(events).toEqual(['managed', 'personal', 'auth-stub']); expect(await store.status(uid)).toBeUndefined();
  expect((await plan.get()).exists).toBe(false);
  expect((await db.doc(`accountDeletionRequests/${uid}/exportErasure/generation-2`).get()).exists).toBe(false);
  expect((await unrelated.get()).exists).toBe(true);
});
