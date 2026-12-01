import { randomUUID, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { stageManagedResearch } from '../../../scripts/managed-research-migration.mjs';
import { runManagedResearchImport, MANAGED_TARGET, MANAGED_TENANT } from '../../../scripts/managed-research-import.mjs';
import { sha256, ledgerSha256 } from '../../../scripts/local-repair-export-erasure.mjs';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error('Loopback synthetic emulator only');
const emulatorTest = host ? test : test.skip; let app; let db;
beforeAll(() => { if (host) { app = initializeApp({ projectId: 'demo-managed-import-fixture' }, `staged-import-${randomUUID()}`); db = getFirestore(app); } });
afterAll(async () => { if (app) await deleteApp(app); });

emulatorTest('actual Admin create precondition preserves an existing fixed-target document even if preflight races', async () => {
  const key = Buffer.alloc(32, 19); const token = (kind, id) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
  const datasetBytes = Buffer.from(JSON.stringify({ schemaVersion: 'existing-repairs.offline.v1', rows: [{ eventKey: token('repair', 'synthetic-repair'), deviceGroup: token('device', 'synthetic-device'), occurredAt: '2025-01-01T00:00:00Z', recordedAt: '2025-01-01T00:00:00Z', components: ['brakes'], accident: false }] }));
  const ledger = { schemaVersion: 'local-repair-erasure-exclusions.v1', deviceGroups: [], eventKeys: [], requestDigests: [] };
  const staged = stageManagedResearch({ datasetBytes, key, ledger, manifest: { datasetSha256: sha256(datasetBytes), pseudonymKeySha256: sha256(key), erasureLedgerSha256: ledgerSha256(ledger) }, artifacts: [], inventory: { schemaVersion: 'managed-research-migration.v1', tenantId: MANAGED_TENANT, unmanagedCopies: [{ id: 'synthetic-copy', locationClass: 'local', retired: false }], consumers: [{ id: 'synthetic-consumer', version: 'fixture', deployed: false }], artifacts: [] } });
  const time = Date.now(); const authorization = { schemaVersion: 'managed-research-staged-authorization.v1', projectId: 'soo-ri', tenantId: MANAGED_TENANT, target: MANAGED_TARGET, planDigest: staged.summary.planDigest, purpose: 'withdrawal-managed-staging-only', approvedBy: 'synthetic-owner', approvedAt: new Date(time - 1000).toISOString(), expiresAt: new Date(time + 60_000).toISOString(), dateAndPartsRemainUnverified: true, noActivationOrOperationalRecommendation: true };
  const gateway = { projectId: 'soo-ri', readLiveRules: async () => ({ releaseName: 'projects/soo-ri/releases/cloud.firestore', rulesetName: 'projects/soo-ri/rulesets/synthetic', source: await readFile(new URL('../../../firestore.rules', import.meta.url), 'utf8') }), readSourceBindings: async () => ({ repairs: [{ id: 'synthetic-repair', vehicleId: 'synthetic-device' }], deviceAliases: [{ source_collection: 'vehicles', source_id: 'synthetic-device', target_id: 'canonical-fixture' }], canonicalDeviceIds: ['canonical-fixture'] }), targetExists: async () => false, assertLocalInputsUnchanged: async () => {}, createOnly: async (path, state) => db.doc(path).create(state) };
  await db.doc(MANAGED_TARGET).delete(); // Only the fixed path in the demo emulator project.
  const call = () => runManagedResearchImport({ staged, authorization, options: { apply: true, project: 'soo-ri', confirmPlan: staged.summary.planDigest }, openGateway: async () => gateway, now: () => time });
  expect((await call()).cloudWrites).toBe(1);
  const before = (await db.doc(MANAGED_TARGET).get()).data(); expect(before.status).toBe('staged'); expect(before.inventory.unmanaged_copies_cleared).toBe(false);
  await expect(call()).rejects.toMatchObject({ code: 'MANAGED_TARGET_ALREADY_EXISTS' });
  expect((await db.doc(MANAGED_TARGET).get()).data()).toEqual(before);
});
