import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runManagedResearchImport } from './managed-research-import.mjs';
import { sha256, managedInventoryVersion } from './local-repair-export-erasure.mjs';
import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

function approvedFixture() {
  const key = Buffer.alloc(32, 7); const token = (kind, id) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
  const dataset = JSON.stringify({ schemaVersion: 'existing-repairs.offline.v1', rows: [{ eventKey: token('repair', 'repair-a'), deviceGroup: token('device', 'device-a') }] });
  const inventory = { unmanaged_copies_cleared: false, consumer_inventory_complete: false, pseudonym_key_sha256: sha256(key) };
  const state = { tenant_id: '01a03b5d-d400-76ea-a478-7c676b7ca817', status: 'staged', dataset_json: dataset, pseudonym_key_base64: key.toString('base64'), manifest: { datasetSha256: sha256(dataset), pseudonymKeySha256: sha256(key) }, inventory, inventory_version: managedInventoryVersion('01a03b5d-d400-76ea-a478-7c676b7ca817', inventory) };
  const digest = sha256(JSON.stringify(state));
  return { staged: { state, summary: { planDigest: digest } }, options: { apply: true, project: 'soo-ri', confirmPlan: digest }, authorization: { schemaVersion: 'managed-research-staged-authorization.v1', projectId: 'soo-ri', tenantId: state.tenant_id, target: 'managedResearchExports/active', planDigest: digest, purpose: 'withdrawal-managed-staging-only', approvedBy: 'synthetic-owner', approvedAt: '2026-10-19T00:00:00.000Z', expiresAt: '2026-10-20T00:00:00.000Z', dateAndPartsRemainUnverified: true, noActivationOrOperationalRecommendation: true } };
}
async function gateway() {
  return { projectId: 'soo-ri', readLiveRules: async () => ({ releaseName: 'projects/soo-ri/releases/cloud.firestore', rulesetName: 'projects/soo-ri/rulesets/synthetic', source: await readFile(new URL('../packages/firebase-rules/test/fixtures/historical-canonical-client.rules', import.meta.url), 'utf8') }),
    readSourceBindings: async () => ({ repairs: [{ id: 'repair-a', vehicleId: 'device-a' }], deviceAliases: [{ source_collection: 'vehicles', source_id: 'device-a', target_id: 'canonical-a' }], canonicalDeviceIds: ['canonical-a'] }),
    targetExists: async () => false, assertLocalInputsUnchanged: async () => {}, createOnly: async () => ({ created: true }) };
}

test('default dry-run never opens the production Admin gateway', async () => {
  const result = await runManagedResearchImport({ staged: { state: {}, summary: { mode: 'dry-run', cloudWrites: false } }, options: {}, openGateway: async () => { throw new Error('Production must not be contacted'); } });
  assert.equal(result.mode, 'dry-run'); assert.equal(result.cloudWrites, false);
  assert.equal(result.fullReleaseAuthorized, false); assert.equal(result.legacyClientIncidentResolved, false);
});
test('apply must bind explicit project, exact plan and dated staging-only authorization before network', async () => {
  const f = approvedFixture();
  for (const patch of [{ project: undefined }, { project: 'another-project' }, { confirmPlan: '0'.repeat(64) }]) {
    await assert.rejects(runManagedResearchImport({ ...f, options: { ...f.options, ...patch }, openGateway: async () => { throw new Error('MUST_NOT_OPEN'); }, now: () => Date.parse('2026-10-19T01:00:00Z') }), { code: 'STAGED_IMPORT_PLAN_UNAPPROVED' });
  }
});
test('missing, expired, foreign or overbroad authorization never opens Admin', async () => {
  const f = approvedFixture();
  for (const authorization of [undefined, { ...f.authorization, tenantId: 'foreign' }, { ...f.authorization, expiresAt: '2026-10-19T00:30:00Z' }, { ...f.authorization, dateAndPartsRemainUnverified: false }, { ...f.authorization, noActivationOrOperationalRecommendation: false }]) {
    await assert.rejects(runManagedResearchImport({ ...f, authorization, openGateway: async () => { throw new Error('MUST_NOT_OPEN'); }, now: () => Date.parse('2026-10-19T01:00:00Z') }), { code: 'STAGED_IMPORT_AUTHORIZATION_REQUIRED' });
  }
});
test('apply rejects a stale/mismatched deployed Rules boundary before any managed write', async () => {
  const f = approvedFixture();
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ projectId: 'soo-ri', readLiveRules: async () => ({ releaseName: 'projects/soo-ri/releases/cloud.firestore', rulesetName: 'projects/soo-ri/rulesets/synthetic', source: 'rules_version = "2"; service cloud.firestore { match /{p=**} { allow read, write: if true; } }' }), createOnly: async () => { throw new Error('MUST_NOT_WRITE'); } }) }), { code: 'LIVE_RULES_BOUNDARY_MISMATCH' });
});
test('all fixed export rows and device groups must still bind to current source and selected tenant', async () => {
  const f = approvedFixture(); const db = await gateway();
  for (const binding of [ { repairs: [], deviceAliases: [], canonicalDeviceIds: [] }, { repairs: [{ id: 'repair-a', vehicleId: 'different-device' }], deviceAliases: [], canonicalDeviceIds: [] }, { repairs: [{ id: 'repair-a', vehicleId: 'device-a' }], deviceAliases: [], canonicalDeviceIds: [] } ]) {
    await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, readSourceBindings: async () => binding, createOnly: async () => { throw new Error('MUST_NOT_WRITE'); } }) }), { code: 'CURRENT_SOURCE_BINDING_MISMATCH' });
  }
});
test('approved import creates exactly the fixed STAGED target and never overwrites an existing document', async () => {
  const f = approvedFixture(); const db = await gateway(); let created;
  const result = await runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, createOnly: async (target, state) => { created = { target, state }; } }) });
  assert.equal(created.target, 'managedResearchExports/active'); assert.equal(created.state.status, 'staged'); assert.equal(created.state.inventory.unmanaged_copies_cleared, false); assert.equal(created.state.inventory.consumer_inventory_complete, false);
  assert.equal(result.cloudWrites, 1); assert.equal(result.activationAllowed, false); assert.equal(result.accountDeletes, 0); assert.equal(result.sourceFileWrites, 0);
  assert(!JSON.stringify(result).includes(f.staged.state.pseudonym_key_base64));
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, targetExists: async () => true, createOnly: async () => { throw new Error('MUST_NOT_WRITE'); } }) }), { code: 'MANAGED_TARGET_ALREADY_EXISTS' });
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, createOnly: async () => { throw Object.assign(new Error('secret provider text'), { code: 6 }); } }) }), { code: 'MANAGED_TARGET_ALREADY_EXISTS' });
});
test('missing local snapshot verification blocks creation rather than silently skipping it', async () => {
  const f = approvedFixture(); const db = await gateway();
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, assertLocalInputsUnchanged: undefined }) }), { code: 'LOCAL_INPUT_BASELINE_REQUIRED' });
});
test('Rules drift, local input changes and altered key material block the final create', async () => {
  const f = approvedFixture(); const db = await gateway(); let reads = 0;
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, readLiveRules: async () => { const rules = await db.readLiveRules(); return ++reads > 1 ? { ...rules, rulesetName: 'projects/soo-ri/rulesets/drift' } : rules; } }) }), { code: 'LIVE_RULES_BOUNDARY_CHANGED' });
  await assert.rejects(runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, assertLocalInputsUnchanged: async () => { throw Object.assign(new Error('secret file path'), { code: 'LOCAL_INPUT_CHANGED' }); } }) }), { code: 'LOCAL_INPUT_CHANGED' });
  const changed = structuredClone(f); changed.staged.state.pseudonym_key_base64 = Buffer.alloc(32, 8).toString('base64');
  changed.options.confirmPlan = changed.authorization.planDigest = changed.staged.summary.planDigest = sha256(JSON.stringify(changed.staged.state));
  await assert.rejects(runManagedResearchImport({ ...changed, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => db }), { code: 'CURRENT_KEY_DATASET_BASELINE_MISMATCH' });
});
test('CLI rejects ambiguous apply flags and never prints environment secrets', async () => {
  const run = promisify(execFile);
  try { await run(process.execPath, [new URL('./import-managed-research-stage.mjs', import.meta.url).pathname, '--apply-staged=true'], { env: { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: 'DO_NOT_PRINT_SYNTHETIC_SECRET_PATH' } }); assert.fail('Must reject ambiguous switch'); }
  catch (error) { const body = JSON.parse(error.stderr); assert.equal(body.code, 'INVALID_IMPORT_ARGUMENTS'); assert.equal(body.activationAllowed, false); assert(!error.stderr.includes('DO_NOT_PRINT')); assert.equal(error.stdout, ''); }
});
test('exact historical LIVE source permits private STAGED only after deny matrix, never release readiness', async () => {
  const f = approvedFixture(); const db = await gateway();
  const source = await readFile(new URL('../packages/firebase-rules/test/fixtures/live-legacy-20261019.rules', import.meta.url), 'utf8');
  const result = await runManagedResearchImport({ ...f, now: () => Date.parse('2026-10-19T01:00:00Z'), openGateway: async () => ({ ...db, readLiveRules: async () => ({ releaseName: 'projects/soo-ri/releases/cloud.firestore', rulesetName: 'projects/soo-ri/rulesets/captured-legacy', source }) }) });
  assert.equal(result.status, 'staged'); assert.equal(result.fullReleaseAuthorized, false); assert.equal(result.legacyClientIncidentResolved, false);
  assert.equal(result.rulesAdmissionScope, 'STAGED_ONLY_HISTORICAL_DENY_MATRIX');
});
