import type { Firestore } from 'firebase-admin/firestore';
import { DomainCommandError } from './canonical.js';
import type { DeletionRequest } from './account-deletion.js';
import { planLocalExportErasure, sha256, ledgerSha256, managedInventoryVersion, type ErasureLedger } from '../../../scripts/local-repair-export-erasure.mjs';

const HEX = /^[a-f0-9]{64}$/;
const STATE_PATH = 'managedResearchExports/active';
const deny = (code: string): never => { throw new DomainCommandError(code, '연구 자료 삭제·보존 검증이 필요합니다.', 503); };
export type ResearchErasureScope = { schema_version: 1; firebase_uid: string; generation: number; legacy_device_ids: string[]; legacy_repair_ids: string[]; alias_inventory_hash: string };
export function researchAliasHash(scope: Omit<ResearchErasureScope, 'alias_inventory_hash'>): string {
  // Firestore may reorder map keys; the binding must survive a durable roundtrip.
  return sha256(JSON.stringify([scope.schema_version, scope.firebase_uid, scope.generation,
    [...new Set(scope.legacy_device_ids)].sort(), [...new Set(scope.legacy_repair_ids)].sort()]));
}
export function validateResearchScope(scope: ResearchErasureScope | undefined, request: Pick<DeletionRequest, 'firebase_uid' | 'generation'>): ResearchErasureScope {
  if (!scope || scope.schema_version !== 1 || !scope.firebase_uid || !Number.isSafeInteger(scope.generation) || scope.generation < 1 || scope.firebase_uid !== request.firebase_uid || scope.generation !== request.generation ||
      !Array.isArray(scope.legacy_device_ids) || !Array.isArray(scope.legacy_repair_ids) ||
      [...scope.legacy_device_ids, ...scope.legacy_repair_ids].some((id) => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(id))) return deny('RESEARCH_SCOPE_INVALID');
  const { alias_inventory_hash, ...body } = scope;
  if (!HEX.test(alias_inventory_hash) || researchAliasHash(body) !== alias_inventory_hash) return deny('RESEARCH_SCOPE_INVALID');
  return scope;
}
export type ManagedArtifact = { source_dataset_sha256: string; status: 'active' | 'invalidated'; storage: 'managed'; payload_json?: string };
export type ManagedResearchState = {
  schema_version: 1; tenant_id: string; status: 'staged' | 'ready' | 'invalidated'; revision: number;
  inventory_version: string; inventory: { schema_version: 1; baseline_dataset_sha256: string; pseudonym_key_sha256: string;
    unmanaged_copies_cleared: boolean; consumer_inventory_complete: boolean; owner_attestation_sha256: string;
    artifacts: Record<string, { source_dataset_sha256: string; payload_sha256: string }> };
  dataset_json: string; manifest: Record<string, unknown>; pseudonym_key_base64: string;
  exclusions: ErasureLedger; artifacts: Record<string, ManagedArtifact>; invalidated_dataset_sha256s: string[];
};
export type ResearchValidity = { tenantId: string; status: 'ready' | 'blocked' | 'invalidated'; inventoryVersion: string | null; datasetSha256: string | null; artifactIds: string[] };
export function assertManagedResearchState(value: unknown): ManagedResearchState {
  if (!value || typeof value !== 'object') return deny('RESEARCH_EXPORT_NOT_MANAGED');
  const state = value as ManagedResearchState;
  if (state.schema_version !== 1 || !['ready', 'invalidated'].includes(state.status) || !state.tenant_id ||
      !Number.isSafeInteger(state.revision) || state.revision < 1 || !HEX.test(state.inventory_version ?? '') ||
      state.inventory?.unmanaged_copies_cleared !== true || state.inventory?.consumer_inventory_complete !== true ||
      !HEX.test(state.inventory?.owner_attestation_sha256 ?? '')) return deny('RESEARCH_UNMANAGED_COPIES');
  if (state.inventory.schema_version !== 1 || !HEX.test(state.inventory.baseline_dataset_sha256 ?? '') ||
      state.inventory_version !== managedInventoryVersion(state.tenant_id, state.inventory)) return deny('RESEARCH_INVENTORY_VERSION_INVALID');
  if (typeof state.dataset_json !== 'string' || Buffer.byteLength(JSON.stringify(state)) > 800_000 ||
      state.manifest?.datasetSha256 !== sha256(state.dataset_json) || typeof state.pseudonym_key_base64 !== 'string') return deny('RESEARCH_STATE_INVALID');
  const key = Buffer.from(state.pseudonym_key_base64, 'base64');
  if (key.length !== 32 || key.toString('base64') !== state.pseudonym_key_base64 || state.manifest.pseudonymKeySha256 !== sha256(key) || state.inventory.pseudonym_key_sha256 !== sha256(key)) return deny('RESEARCH_KEY_BASELINE_INVALID');
  try { if (state.manifest.erasureLedgerSha256 !== ledgerSha256(state.exclusions)) return deny('RESEARCH_LEDGER_INVALID'); }
  catch { return deny('RESEARCH_LEDGER_INVALID'); }
  const payload = JSON.parse(state.dataset_json) as { schemaVersion?: unknown; rows?: Array<Record<string, unknown>> };
  if (payload.schemaVersion !== 'existing-repairs.offline.v1' || !Array.isArray(payload.rows) || payload.rows.length > 2000 ||
      payload.rows.some((row) => !row || typeof row !== 'object' || !HEX.test(String(row.eventKey)) || !HEX.test(String(row.deviceGroup)) ||
        Object.keys(row).some((field) => !['eventKey', 'deviceGroup', 'occurredAt', 'recordedAt', 'accident', 'components'].includes(field)))) return deny('RESEARCH_STATE_INVALID');
  if (!state.artifacts || Array.isArray(state.artifacts) || !Array.isArray(state.invalidated_dataset_sha256s) || state.invalidated_dataset_sha256s.some((id) => !HEX.test(id))) return deny('RESEARCH_ARTIFACT_INVENTORY_INVALID');
  if (!state.inventory.artifacts || JSON.stringify(Object.keys(state.artifacts).sort()) !== JSON.stringify(Object.keys(state.inventory.artifacts).sort())) return deny('RESEARCH_ARTIFACT_INVENTORY_INVALID');
  for (const [id, artifact] of Object.entries(state.artifacts)) {
    const registered = state.inventory.artifacts[id];
    if (!/^[a-z0-9_-]{1,100}$/.test(id) || artifact?.storage !== 'managed' || !HEX.test(artifact.source_dataset_sha256 ?? '') ||
        !registered || registered.source_dataset_sha256 !== artifact.source_dataset_sha256 || !HEX.test(registered.payload_sha256 ?? '') ||
        !['active', 'invalidated'].includes(artifact.status) || artifact.status === 'invalidated' && artifact.payload_json !== undefined ||
        artifact.status === 'active' && (typeof artifact.payload_json !== 'string' || sha256(artifact.payload_json) !== registered.payload_sha256 || state.invalidated_dataset_sha256s.includes(artifact.source_dataset_sha256))) return deny('RESEARCH_ARTIFACT_INVENTORY_INVALID');
  }
  return state;
}
export function managedResearchValidity(tenantId: string, value: unknown): ResearchValidity {
  const blocked: ResearchValidity = { tenantId, status: 'blocked', inventoryVersion: null, datasetSha256: null, artifactIds: [] };
  try {
    const state = assertManagedResearchState(value);
    if (state.tenant_id !== tenantId) return blocked;
    const hash = String(state.manifest.datasetSha256);
    return { tenantId, status: state.status === 'ready' ? 'ready' : 'invalidated', inventoryVersion: `${state.inventory_version}:${state.revision}`, datasetSha256: hash,
      artifactIds: Object.entries(state.artifacts).filter(([, artifact]) => artifact.status === 'active' && artifact.source_dataset_sha256 === hash).map(([id]) => id).sort() };
  } catch { return blocked; }
}
export function filterManagedResearch(stateValue: unknown, scope: ResearchErasureScope, request: Pick<DeletionRequest, 'firebase_uid' | 'generation'>) {
  validateResearchScope(scope, request);
  const state = assertManagedResearchState(stateValue);
  const requestDigest = sha256(`${request.firebase_uid}\u001f${request.generation}\u001f${scope.alias_inventory_hash}`);
  const dataset = JSON.parse(state.dataset_json) as { rows: unknown[] };
  // A truly empty alias set is meaningful only because it was captured by the
  // full source plan before deleting memberships/legacy associations.
  const result = planLocalExportErasure({ datasetBytes: Buffer.from(state.dataset_json), manifest: state.manifest,
    key: Buffer.from(state.pseudonym_key_base64, 'base64'), ledger: state.exclusions,
    request: { schemaVersion: 'local-repair-erasure-request.v1', requestDigest, generation: request.generation, identityInventoryComplete: true,
      legacyDeviceIds: scope.legacy_device_ids, legacyRepairIds: scope.legacy_repair_ids,
      expectedNoLegacySubject: scope.legacy_device_ids.length + scope.legacy_repair_ids.length === 0 } });
  if (!Array.isArray(dataset.rows) || result.summary.pseudonymKeyBaselineVerified !== true) return deny('RESEARCH_KEY_BASELINE_INVALID');
  const beforeHash = result.summary.beforeDatasetSha256;
  const changed = beforeHash !== result.summary.afterDatasetSha256;
  const invalidated = new Set(state.invalidated_dataset_sha256s);
  if (changed) invalidated.add(beforeHash);
  const affectedArtifacts: string[] = [];
  const artifacts = Object.fromEntries(Object.entries(state.artifacts).map(([id, artifact]) => {
    if (changed && artifact.source_dataset_sha256 === beforeHash && artifact.status === 'active') {
      affectedArtifacts.push(id);
      // Do not preserve the old trained/report payload in the managed record.
      return [id, { source_dataset_sha256: beforeHash, status: 'invalidated' as const, storage: 'managed' as const }];
    }
    return [id, artifact];
  }));
  const next: ManagedResearchState = { ...state, dataset_json: result.afterBytes.toString('utf8'), manifest: result.afterManifest,
    exclusions: result.afterLedger, artifacts, invalidated_dataset_sha256s: [...invalidated].sort(),
    revision: state.revision + (changed ? 1 : 0), status: changed ? 'invalidated' : state.status };
  return { state: next, requestDigest, removedRows: result.summary.removedRows, affectedArtifacts: affectedArtifacts.sort(), beforeHash, afterHash: result.summary.afterDatasetSha256 };
}

export async function eraseManagedResearchExport(db: Firestore, request: DeletionRequest, scope: ResearchErasureScope | undefined, assertLease: () => Promise<void>): Promise<void> {
  validateResearchScope(scope, request);
  await assertLease();
  const stateRef = db.doc(STATE_PATH);
  const receiptRef = db.doc(`accountDeletionRequests/${request.firebase_uid}/exportErasure/generation-${request.generation}`);
  await db.runTransaction(async (tx) => {
    const [requestDoc, stateDoc, oldReceipt] = await tx.getAll(db.doc(`accountDeletionRequests/${request.firebase_uid}`), stateRef, receiptRef);
    if (!requestDoc || !stateDoc || !oldReceipt) return deny('RESEARCH_STATE_INVALID');
    const live = requestDoc.data();
    if (live?.firebase_uid !== request.firebase_uid || live.generation !== request.generation || live.state !== 'processing' || live.lease_id !== request.lease_id || Number(live.lease_until_ms) <= Date.now()) return deny('RESEARCH_ERASURE_LEASE_LOST');
    if (oldReceipt.exists) {
      const prior = oldReceipt.data();
      if (prior?.firebase_uid !== request.firebase_uid || prior.generation !== request.generation || prior.alias_inventory_hash !== scope!.alias_inventory_hash || prior.schema_version !== 1 ||
          prior.status !== 'verified' || prior.managed_artifacts_invalidated !== true || prior.unmanaged_copies_cleared !== true ||
          !HEX.test(String(prior.dataset_after_sha256)) || !HEX.test(String(prior.inventory_version)) || !HEX.test(String(prior.request_digest)) || !Number.isSafeInteger(prior.verified_revision) || prior.verified_revision < 1) return deny('RESEARCH_RECEIPT_INVALID');
    }
    const result = filterManagedResearch(stateDoc.data(), scope!, request);
    tx.set(stateRef, result.state);
    tx.set(receiptRef, { schema_version: 1, firebase_uid: request.firebase_uid, generation: request.generation,
      alias_inventory_hash: scope!.alias_inventory_hash, inventory_version: result.state.inventory_version,
      verified_revision: result.state.revision, dataset_after_sha256: result.afterHash,
      request_digest: result.requestDigest, status: 'verified', managed_artifacts_invalidated: true,
      unmanaged_copies_cleared: true, removed_rows: result.removedRows, affected_artifact_ids: result.affectedArtifacts });
  });
  await assertLease();
}
export async function verifyManagedResearchReceipt(db: Firestore, request: DeletionRequest, scope: ResearchErasureScope | undefined): Promise<void> {
  validateResearchScope(scope, request);
  const [record, stateDoc] = await Promise.all([db.doc(`accountDeletionRequests/${request.firebase_uid}/exportErasure/generation-${request.generation}`).get(), db.doc(STATE_PATH).get()]);
  const receipt = record.data();
  const state = assertManagedResearchState(stateDoc.data());
  if (receipt?.schema_version !== 1 || receipt.firebase_uid !== request.firebase_uid || receipt.generation !== request.generation ||
      receipt.alias_inventory_hash !== scope!.alias_inventory_hash || receipt.inventory_version !== state.inventory_version ||
      receipt.status !== 'verified' || receipt.managed_artifacts_invalidated !== true || receipt.unmanaged_copies_cleared !== true ||
      !HEX.test(String(receipt.dataset_after_sha256)) || !Number.isSafeInteger(receipt.verified_revision) || receipt.verified_revision < 1 || receipt.verified_revision > state.revision) return deny('RESEARCH_RECEIPT_INVALID');
  // Recompute against current state: a stale receipt cannot cover reintroduced rows.
  const proof = filterManagedResearch(state, scope!, request);
  if (proof.removedRows !== 0 || proof.requestDigest !== receipt.request_digest ||
      ledgerSha256(proof.state.exclusions) !== ledgerSha256(state.exclusions)) return deny('RESEARCH_RECEIPT_STALE');
}
export async function readManagedResearchValidity(db: Firestore, tenantId: string): Promise<ResearchValidity> {
  return managedResearchValidity(tenantId, (await db.doc(STATE_PATH).get()).data());
}
