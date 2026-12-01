import { createHmac } from 'node:crypto';
import { ledgerSha256, managedInventoryVersion, sha256 } from '../../../scripts/local-repair-export-erasure.mjs';
import { researchAliasHash, type ManagedResearchState, type ResearchErasureScope } from '../src/managed-research-erasure.js';

// Deliberately synthetic; never loaded from a production credential or export.
export function managedFixture() {
  const key = Buffer.alloc(32, 17);
  const token = (kind: string, id: string) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
  const rows = ['a', 'b'].map((id) => ({ eventKey: token('repair', `repair-${id}`), deviceGroup: token('device', `device-${id}`), occurredAt: '2025-01-01T00:00:00.000Z', recordedAt: '2025-01-01T00:00:00.000Z', accident: false, components: ['brakes'] }));
  const dataset = JSON.stringify({ schemaVersion: 'existing-repairs.offline.v1', scope: 'legacy_repairs_not_exposure', rows });
  const exclusions = { schemaVersion: 'local-repair-erasure-exclusions.v1' as const, deviceGroups: [], eventKeys: [], requestDigests: [] };
  const payload = JSON.stringify({ aggregateCount: 2 });
  const inventory = { schema_version: 1 as const, baseline_dataset_sha256: sha256(dataset), pseudonym_key_sha256: sha256(key), unmanaged_copies_cleared: true, consumer_inventory_complete: true, owner_attestation_sha256: 'a'.repeat(64), artifacts: {
    affected: { source_dataset_sha256: sha256(dataset), payload_sha256: sha256(payload) },
    unrelated: { source_dataset_sha256: 'b'.repeat(64), payload_sha256: sha256(payload) },
  } };
  const state: ManagedResearchState = { schema_version: 1, tenant_id: 'synthetic-tenant', status: 'ready', revision: 1, inventory_version: managedInventoryVersion('synthetic-tenant', inventory), inventory, dataset_json: dataset,
    manifest: { datasetSha256: sha256(dataset), pseudonymKeySha256: sha256(key), erasureLedgerSha256: ledgerSha256(exclusions) }, pseudonym_key_base64: key.toString('base64'), exclusions,
    artifacts: { affected: { storage: 'managed', status: 'active', source_dataset_sha256: sha256(dataset), payload_json: payload }, unrelated: { storage: 'managed', status: 'active', source_dataset_sha256: 'b'.repeat(64), payload_json: payload } }, invalidated_dataset_sha256s: [] };
  const body = { schema_version: 1 as const, firebase_uid: 'synthetic-user-a', generation: 1, legacy_device_ids: ['device-a'], legacy_repair_ids: ['repair-a'] };
  const scope: ResearchErasureScope = { ...body, alias_inventory_hash: researchAliasHash(body) };
  return { state, scope, request: { firebase_uid: body.firebase_uid, generation: body.generation } };
}
