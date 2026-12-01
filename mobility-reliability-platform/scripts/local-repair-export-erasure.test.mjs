import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256, ledgerSha256, planLocalExportErasure, prepareLocalExportErasure, applyLocalExportErasure, loadErasureLedger, excludedByErasure, withExportMutationLock } from './local-repair-export-erasure.mjs';

const key = Buffer.alloc(32, 17); // Synthetic test key, never used with real data.
const token = (kind, id) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
const ledger = { schemaVersion: 'local-repair-erasure-exclusions.v1', deviceGroups: [], eventKeys: [], requestDigests: [] };
const request = { schemaVersion: 'local-repair-erasure-request.v1', requestDigest: 'a'.repeat(64), generation: 1, identityInventoryComplete: true, legacyDeviceIds: ['synthetic-device-a'], legacyRepairIds: [] };
function fixture() {
  const rows = ['a', 'b', 'a'].map((person, index) => ({ eventKey: token('repair', `synthetic-${index}`), deviceGroup: token('device', `synthetic-device-${person}`), occurredAt: `2025-01-0${index + 1}T00:00:00.000Z`, recordedAt: `2025-01-0${index + 1}T00:00:00.000Z`, accident: false, components: ['brakes'] }));
  const datasetBytes = Buffer.from(JSON.stringify({ schemaVersion: 'existing-repairs.offline.v1', scope: 'legacy_repairs_not_exposure', rows }));
  return { datasetBytes, manifest: { datasetSha256: sha256(datasetBytes) }, key, ledger, request };
}
async function sandbox(action) {
  const directory = await mkdtemp(join(tmpdir(), 'synthetic-repair-erasure-'));
  const f = fixture();
  await writeFile(join(directory, 'dataset.json'), f.datasetBytes, { mode: 0o600 });
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(f.manifest), { mode: 0o600 });
  await writeFile(join(directory, 'pseudonym.key'), key, { mode: 0o600 });
  try { return await action(directory, f); }
  finally { await rm(directory, { recursive: true }); } // Only this mkdtemp-owned synthetic directory.
}
test('pure deterministic plan removes only the subject device group and contains no raw identifiers', () => {
  const f = fixture();
  const a = planLocalExportErasure(f); const b = planLocalExportErasure(f);
  assert.equal(a.planDigest, b.planDigest);
  assert.equal(a.summary.removedRows, 2);
  assert.deepEqual(JSON.parse(a.afterBytes).rows, [JSON.parse(f.datasetBytes).rows[1]]);
  assert(!JSON.stringify(a.summary).includes('synthetic-device'));
  assert.equal(a.afterManifest.eligible, 1);
});
test('rejects missing verified identity scope, tampered manifest and wrong key size', () => {
  const f = fixture();
  for (const broken of [
    { ...f, request: { ...request, identityInventoryComplete: false } },
    { ...f, manifest: { datasetSha256: 'b'.repeat(64) } },
    { ...f, key: Buffer.alloc(3) },
    { ...f, manifest: { ...f.manifest, pseudonymKeySha256: sha256(Buffer.alloc(32, 99)) } },
  ]) assert.throws(() => planLocalExportErasure(broken));
});
test('dry run leaves all synthetic bytes unchanged and creates no receipt or lock', async () => sandbox(async (directory, f) => {
  await prepareLocalExportErasure(directory, request);
  assert.deepEqual(await readFile(join(directory, 'dataset.json')), f.datasetBytes);
  assert.deepEqual((await readdir(directory)).sort(), ['dataset.json', 'manifest.json', 'pseudonym.key']);
}));
test('synthetic apply commits exclusions before a later export can reintroduce erased rows', async () => sandbox(async (directory, f) => {
  const plan = await prepareLocalExportErasure(directory, request);
  const receipt = await applyLocalExportErasure(directory, request, plan.planDigest);
  assert.equal(receipt.localDatasetErasureComplete, true);
  assert.equal(receipt.globalErasureComplete, false);
  assert.equal(receipt.derivedArtifactErasureVerified, false);
  const loaded = await loadErasureLedger(directory);
  assert.equal(excludedByErasure(JSON.parse(f.datasetBytes).rows[0], loaded), true);
  assert.equal(excludedByErasure(JSON.parse(f.datasetBytes).rows[1], loaded), false);
  assert.equal(JSON.parse(await readFile(join(directory, 'dataset.json'))).rows.length, 1);
  assert.equal(JSON.parse(await readFile(join(directory, 'artifact-invalidation.json'))).status, 'REGENERATION_REQUIRED');
  assert.deepEqual(await readFile(join(directory, 'pseudonym.key')), key); // Other subjects remain usable.
}));
test('changed plan digest refuses mutations and lock is released', async () => sandbox(async (directory, f) => {
  await assert.rejects(applyLocalExportErasure(directory, request, '0'.repeat(64)), { code: 'LOCAL_ERASURE_PLAN_CHANGED' });
  assert.deepEqual(await readFile(join(directory, 'dataset.json')), f.datasetBytes);
  assert(!(await readdir(directory)).includes('.mutation.lock'));
}));
test('export and erasure locks exclude concurrent writers', async () => sandbox(async (directory) => {
  await withExportMutationLock(directory, async () => {
    await assert.rejects(withExportMutationLock(directory, async () => {}), { code: 'LOCAL_EXPORT_LOCKED' });
  });
}));
test('missing non-empty committed ledger fails closed but an untouched empty ledger may remain absent', async () => sandbox(async (directory) => {
  await writeFile(join(directory, 'manifest.json'), JSON.stringify({ erasureLedgerSha256: ledgerSha256(ledger) }), { mode: 0o600 });
  assert.deepEqual(await loadErasureLedger(directory), ledger);
  await writeFile(join(directory, 'manifest.json'), JSON.stringify({ erasureLedgerSha256: 'f'.repeat(64) }), { mode: 0o600 });
  await assert.rejects(loadErasureLedger(directory), { code: 'ERASURE_LEDGER_MISSING' });
}));
test('rerun after successful cleanup is idempotent and does not resurrect removed rows', async () => sandbox(async (directory) => {
  const first = await prepareLocalExportErasure(directory, request);
  await applyLocalExportErasure(directory, request, first.planDigest);
  const next = await prepareLocalExportErasure(directory, request);
  assert.equal(next.summary.removedRows, 0);
  await applyLocalExportErasure(directory, request, next.planDigest);
  assert.equal(JSON.parse(await readFile(join(directory, 'dataset.json'))).rows.length, 1);
  const invalidation = JSON.parse(await readFile(join(directory, 'artifact-invalidation.json')));
  assert.deepEqual(invalidation.invalidatedDatasetSha256s, [first.summary.beforeDatasetSha256]);
  assert(!invalidation.invalidatedDatasetSha256s.includes(next.summary.afterDatasetSha256));
}));
test('successive subject cleanup preserves all prior invalidated dataset lineages', async () => sandbox(async (directory) => {
  const first = await prepareLocalExportErasure(directory, request);
  await applyLocalExportErasure(directory, request, first.planDigest);
  const nextRequest = { ...request, requestDigest: 'b'.repeat(64), legacyDeviceIds: ['synthetic-device-b'] };
  const second = await prepareLocalExportErasure(directory, nextRequest);
  await applyLocalExportErasure(directory, nextRequest, second.planDigest);
  const invalidation = JSON.parse(await readFile(join(directory, 'artifact-invalidation.json')));
  assert.deepEqual(invalidation.invalidatedDatasetSha256s, [first.summary.beforeDatasetSha256, second.summary.beforeDatasetSha256].sort());
  assert.equal(JSON.parse(await readFile(join(directory, 'dataset.json'))).rows.length, 0);
}));
