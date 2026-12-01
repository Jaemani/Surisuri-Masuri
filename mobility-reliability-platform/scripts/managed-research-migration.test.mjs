import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stageManagedResearch } from './managed-research-migration.mjs';
import { ledgerSha256, sha256 } from './local-repair-export-erasure.mjs';
function fixture() {
  const datasetBytes = Buffer.from(JSON.stringify({ schemaVersion: 'existing-repairs.offline.v1', rows: [] })); const key = Buffer.alloc(32, 7);
  const ledger = { schemaVersion: 'local-repair-erasure-exclusions.v1', deviceGroups: [], eventKeys: [], requestDigests: [] };
  const payload = Buffer.from('{"aggregateCount":0}');
  return { datasetBytes, key, ledger, manifest: { datasetSha256: sha256(datasetBytes), pseudonymKeySha256: sha256(key), erasureLedgerSha256: ledgerSha256(ledger) }, inventory: {
    schemaVersion: 'managed-research-migration.v1', tenantId: 'synthetic-tenant', unmanagedCopies: [{ id: 'laptop-export', locationClass: 'local', retired: false }], consumers: [{ id: 'console', version: 'synthetic-version', deployed: false }], artifacts: [{ id: 'aggregate', sourceDatasetSha256: sha256(datasetBytes), payloadSha256: sha256(payload) }],
  }, artifacts: [{ id: 'aggregate', bytes: payload }] };
}
test('dry-run stages private payload in memory only and cannot manufacture readiness', () => {
  const result = stageManagedResearch(fixture());
  assert.equal(result.state.status, 'staged'); assert.equal(result.state.inventory.unmanaged_copies_cleared, false); assert.equal(result.state.inventory.consumer_inventory_complete, false);
  assert.equal(result.summary.activationAllowed, false); assert.equal(result.summary.cloudWrites, false); assert.equal(result.summary.localDeletes, false);
  assert.equal(result.summary.createOnly, true); assert.match(result.summary.planDigest, /^[a-f0-9]{64}$/); assert(result.summary.stagedDocumentBytes < 800_000);
  assert(!JSON.stringify(result.summary).includes('pseudonym_key_base64'));
});
test('missing key baseline, unregistered artifact, unspecified copies and consumers reject', () => {
  for (const mutate of [f => { delete f.manifest.pseudonymKeySha256; }, f => { f.key = Buffer.alloc(32, 8); }, f => { f.inventory.artifacts = []; }, f => { f.inventory.unmanagedCopies = []; }, f => { f.inventory.consumers = []; }]) {
    const f = fixture(); mutate(f); assert.throws(() => stageManagedResearch(f));
  }
});
test('dated source-bound proof supplements only missing legacy baselines without mutating original manifest', () => {
  const f = fixture(); delete f.manifest.pseudonymKeySha256; delete f.manifest.erasureLedgerSha256;
  const baselineProof = { schemaVersion: 'managed-research-key-baseline.v1', verifiedAt: '2026-10-19T00:00:00.000Z', sourceProjectId: 'soo-ri', sourceCollection: 'repairs', datasetSha256: sha256(f.datasetBytes), pseudonymKeySha256: sha256(f.key), erasureLedgerSha256: ledgerSha256(f.ledger), exportRows: 0, repairTokenMatches: 0, deviceTokenMatches: 0, missingSourceRows: 0, sourceRepairCount: 0, cloudWrites: 0, rawIdentifiersIncluded: false };
  const staged = stageManagedResearch({ ...f, baselineProof });
  assert.equal(staged.state.manifest.pseudonymKeySha256, sha256(f.key)); assert.equal(f.manifest.pseudonymKeySha256, undefined);
  assert.equal(staged.state.status, 'staged'); assert.equal(staged.state.inventory.unmanaged_copies_cleared, false);
  for (const patch of [{ pseudonymKeySha256: '0'.repeat(64) }, { datasetSha256: '0'.repeat(64) }, { missingSourceRows: 1 }, { verifiedAt: 'not-a-date' }, { repairTokenMatches: 1 }, { erasureLedgerSha256: '0'.repeat(64) }]) assert.throws(() => stageManagedResearch({ ...f, baselineProof: { ...baselineProof, ...patch } }));
  assert.throws(() => stageManagedResearch({ ...f, manifest: { ...f.manifest, pseudonymKeySha256: '0'.repeat(64) }, baselineProof }));
});
