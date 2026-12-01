// Pure staging builder. It intentionally cannot produce an active/ready store.
import { sha256, ledgerSha256, managedInventoryVersion } from './local-repair-export-erasure.mjs';
const HEX = /^[a-f0-9]{64}$/;
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export function stageManagedResearch({ datasetBytes, manifest, key, ledger, inventory, artifacts, baselineProof }) {
  if (inventory?.schemaVersion !== 'managed-research-migration.v1' || typeof inventory.tenantId !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(inventory.tenantId) ||
      !Array.isArray(inventory.unmanagedCopies) || inventory.unmanagedCopies.length === 0 ||
      !inventory.unmanagedCopies.every((copy) => /^[a-z0-9_-]{1,100}$/.test(copy.id) && ['local', 'external', 'archive'].includes(copy.locationClass) && typeof copy.retired === 'boolean') ||
      !Array.isArray(inventory.consumers) || !inventory.consumers.length ||
      !inventory.consumers.every((consumer) => /^[a-z0-9_-]{1,100}$/.test(consumer.id) && typeof consumer.version === 'string' && typeof consumer.deployed === 'boolean')) fail('EXPLICIT_COPY_AND_CONSUMER_INVENTORY_REQUIRED');
  const dataset = JSON.parse(datasetBytes.toString('utf8'));
  if (dataset.schemaVersion !== 'existing-repairs.offline.v1' || !Array.isArray(dataset.rows) || dataset.rows.length > 2000) fail('DATASET_SCHEMA_INVALID');
  const datasetHash = sha256(datasetBytes); const keyHash = sha256(key); const ledgerHash = ledgerSha256(ledger);
  // Legacy manifests lack key/ledger baselines. An independently verified,
  // dated private proof may supplement MISSING fields in the in-memory stage;
  // it never rewrites the old files or overrides a contradictory baseline.
  const provenLegacyBaseline = baselineProof?.schemaVersion === 'managed-research-key-baseline.v1' &&
    Number.isFinite(Date.parse(baselineProof.verifiedAt ?? '')) && baselineProof.sourceProjectId === 'soo-ri' && baselineProof.sourceCollection === 'repairs' &&
    baselineProof.datasetSha256 === datasetHash && baselineProof.pseudonymKeySha256 === keyHash && baselineProof.erasureLedgerSha256 === ledgerHash &&
    baselineProof.exportRows === dataset.rows.length && baselineProof.repairTokenMatches === dataset.rows.length && baselineProof.deviceTokenMatches === dataset.rows.length && baselineProof.missingSourceRows === 0 &&
    baselineProof.sourceRepairCount >= dataset.rows.length && baselineProof.cloudWrites === 0 && baselineProof.rawIdentifiersIncluded === false;
  if (manifest.datasetSha256 !== datasetHash || key.length !== 32 || (manifest.pseudonymKeySha256 === undefined ? !provenLegacyBaseline : manifest.pseudonymKeySha256 !== keyHash)) fail('VERIFIED_DATASET_AND_KEY_BASELINE_REQUIRED');
  if (manifest.erasureLedgerSha256 === undefined ? !provenLegacyBaseline : manifest.erasureLedgerSha256 !== ledgerHash) fail('VERIFIED_LEDGER_BASELINE_REQUIRED');
  const stagedManifest = { ...manifest, pseudonymKeySha256: keyHash, erasureLedgerSha256: ledgerHash,
    ...(provenLegacyBaseline ? { legacyBaselineEvidenceSha256: sha256(JSON.stringify(baselineProof)) } : {}) };
  if (!Array.isArray(inventory.artifacts) || inventory.artifacts.length !== artifacts.length || new Set(inventory.artifacts.map((a) => a.id)).size !== artifacts.length) fail('ARTIFACT_INVENTORY_REQUIRED');
  const registered = {}; const stored = {};
  for (const artifact of artifacts) {
    const entry = inventory.artifacts.find((a) => a.id === artifact.id);
    if (!entry || !/^[a-z0-9_-]{1,100}$/.test(entry.id) || !HEX.test(entry.sourceDatasetSha256) || !HEX.test(entry.payloadSha256) || entry.payloadSha256 !== sha256(artifact.bytes)) fail('ARTIFACT_BASELINE_INVALID');
    JSON.parse(artifact.bytes.toString('utf8'));
    registered[entry.id] = { source_dataset_sha256: entry.sourceDatasetSha256, payload_sha256: entry.payloadSha256 };
    stored[entry.id] = { source_dataset_sha256: entry.sourceDatasetSha256, storage: 'managed', status: 'active', payload_json: artifact.bytes.toString('utf8') };
  }
  const serverInventory = { schema_version: 1, baseline_dataset_sha256: manifest.datasetSha256, pseudonym_key_sha256: sha256(key), unmanaged_copies_cleared: false, consumer_inventory_complete: false, owner_attestation_sha256: sha256(JSON.stringify(inventory)), artifacts: registered };
  const state = { schema_version: 1, tenant_id: inventory.tenantId, status: 'staged', revision: 1, inventory_version: managedInventoryVersion(inventory.tenantId, serverInventory), inventory: serverInventory,
    dataset_json: datasetBytes.toString('utf8'), manifest: stagedManifest, pseudonym_key_base64: key.toString('base64'), exclusions: ledger, artifacts: stored, invalidated_dataset_sha256s: [] };
  if (Buffer.byteLength(JSON.stringify(state)) > 800_000) fail('MANAGED_DOCUMENT_SIZE_LIMIT');
  return { state, summary: { mode: 'dry-run', target: 'managedResearchExports/active', createOnly: true, stagedDocumentBytes: Buffer.byteLength(JSON.stringify(state)), planDigest: sha256(JSON.stringify(state)), tenantId: inventory.tenantId, status: 'staged', inventoryVersion: state.inventory_version, datasetSha256: manifest.datasetSha256, rowCount: dataset.rows.length,
    artifactCount: artifacts.length, unmanagedCopyCount: inventory.unmanagedCopies.length, consumerCount: inventory.consumers.length, cloudWrites: false, localDeletes: false, activationAllowed: false } };
}
