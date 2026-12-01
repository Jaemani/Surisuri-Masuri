import { createHash, randomUUID } from 'node:crypto';
import { DomainCommandError } from './canonical.js';
import type { DeletionRequest } from './account-deletion.js';
import { researchAliasHash, type ResearchErasureScope } from './managed-research-erasure.js';

export type ErasureDocument = { path: string; data: Record<string, unknown> };
export type ErasureObject = { bucket: string; path: string; generation: string; tenantId: string; tripId: string };
export type ErasureInventory = {
  documents: ErasureDocument[];
  objects: ErasureObject[];
  /** Inventory/export owners must attest that legacy PII, backups and secondary exports are covered. */
  inventoryComplete: boolean;
};
export type ErasurePlan = {
  researchExportScope?: ResearchErasureScope;
  deleteDocuments: string[];
  deleteObjects: ErasureObject[];
  redactDocuments: { path: string; data: Record<string, unknown>; mode?: 'legacy_vehicle' | 'legacy_repair' | 'legacy_station' }[];
  retainedRepairs: { path: string; data: Record<string, unknown> }[];
};
const sensitiveCollections = new Set(['people', 'privatePeople', 'personRelationships', 'deviceAssignments', 'appInstallations',
  'trips', 'consentRevisions', 'consentStates', 'alerts', 'modelPredictions', 'evidenceFacts', 'reportRuns', 'claims',
  'domainEvents', 'commandIdempotency', 'deadLetters', 'externalIdentifiers', 'importRecords', 'dataAccessGrants',
  'subsidyAccounts', 'subsidyDecisions', 'repairWorkOrders', 'inspections', 'ingestReceipts', 'ingestIdempotency',
  'ingestClientBatches', 'ingestCleanupTargets', 'ingestIntegrityFindings', 'ingestPurgeJobs']);
function containsIdentity(value: unknown, ids: Set<string>): boolean {
  if (typeof value === 'string') return ids.has(value);
  if (Array.isArray(value)) return value.some((item) => containsIdentity(item, ids));
  if (value && typeof value === 'object') return Object.values(value).some((item) => containsIdentity(item, ids));
  return false;
}
export function redactActor(value: unknown, uid: string): unknown {
  if (value === uid) return 'deleted_account';
  if (Array.isArray(value)) return value.map((item) => redactActor(item, uid));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactActor(item, uid)]));
  }
  return value;
}
export function redactLegacyRecord(data: Record<string, unknown>, mode: 'legacy_vehicle' | 'legacy_repair' | 'legacy_station') {
  const allowed = mode === 'legacy_vehicle'
    ? ['_id', 'createdAt', 'manufacturedAt', 'model', 'purchasedAt', 'updatedAt', 'vehicleId']
    : mode === 'legacy_repair'
      ? ['_id', 'batteryVoltage', 'billingPrice', 'createdAt', 'isAccident', 'repairCategories', 'repairStationCode', 'repairStationLabel', 'repairedAt', 'updatedAt', 'vehicleId']
      : ['_id', 'code', 'label', 'city', 'region', 'state', 'createdAt', 'updatedAt'];
  // No memo, name, phone, address, actor identifier or user association survives.
  return Object.fromEntries(allowed.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]));
}
function scoped(path: string) {
  const parts = path.split('/');
  if (parts[0] !== 'tenants' || parts.length < 4 || parts.length % 2 !== 0 || parts.some((part) => !part || part === '.' || part === '..')) return null;
  return { tenant: parts[1]!, collection: parts[2]!, id: parts[3]! };
}

/** Pure, inspectable plan. No raw notes, contact fields, GPS, IDs or device history are retained. */
export function planAccountErasure(request: DeletionRequest, inventory: ErasureInventory): ErasurePlan {
  if (!inventory.inventoryComplete) throw new DomainCommandError('ERASURE_INVENTORY_INCOMPLETE', '개인정보 삭제 대상 검증이 필요합니다.', 503);
  const uid = request.firebase_uid;
  const memberships = inventory.documents.filter((doc) => {
    const scope = scoped(doc.path);
    return scope?.collection === 'memberships' && scope.id === uid;
  });
  const personByTenant = new Map<string, Set<string>>();
  for (const membership of memberships) {
    const scope = scoped(membership.path)!;
    if (membership.data.tenant_id !== scope.tenant || membership.data.firebase_uid !== uid) throw new DomainCommandError('ERASURE_SCOPE_INVALID', '계정 삭제 소속 정보가 일치하지 않습니다.', 503);
    if (typeof membership.data.person_id === 'string') {
      const ids = personByTenant.get(scope.tenant) ?? new Set<string>(); ids.add(membership.data.person_id); personByTenant.set(scope.tenant, ids);
    }
  }
  // Shared person identity must be reconciled, not destroyed on another account's behalf.
  for (const doc of inventory.documents) {
    const scope = scoped(doc.path);
    if (scope?.collection === 'memberships' && scope.id !== uid &&
        personByTenant.get(scope.tenant)?.has(String(doc.data.person_id))) {
      throw new DomainCommandError('ERASURE_SHARED_PERSON', '공유된 개인 식별 연결을 먼저 정리해야 합니다.', 503);
    }
  }
  const paths = new Set(memberships.map((doc) => doc.path));
  const tripIds = new Map<string, Set<string>>();
  const retainedRepairs: ErasurePlan['retainedRepairs'] = [];
  const redactDocuments: ErasurePlan['redactDocuments'] = [];
  const installations = new Set(inventory.documents.filter((doc) => scoped(doc.path)?.collection === 'appInstallations' && doc.data.firebase_uid === uid).map((doc) => doc.path));
  // The saved execution plan supplies idempotency; retained facts need no UID linkage.
  const legacyUserIds = new Set<string>();
  for (const doc of inventory.documents) {
    const scope = scoped(doc.path);
    if (doc.path.split('/').length === 2 && doc.path.startsWith('users/') && doc.data.firebaseUid === uid) legacyUserIds.add(doc.path.split('/')[1]!);
    if (scope?.collection === 'externalIdentifiers' && doc.data.source_collection === 'users' &&
        personByTenant.get(scope.tenant)?.has(String(doc.data.target_id)) && typeof doc.data.source_id === 'string') legacyUserIds.add(doc.data.source_id);
  }
  const legacyUserIdentity = new Set([uid, ...legacyUserIds]);
  const vehicleRows = inventory.documents.filter((doc) => /^vehicles\/[^/]+$/.test(doc.path));
  const legacyVehicles = new Set<string>();
  for (const vehicle of vehicleRows.filter((doc) => legacyUserIdentity.has(String(doc.data.userId)))) {
    for (const alias of [vehicle.path.split('/')[1], vehicle.data._id, vehicle.data.vehicleId]) {
      if (typeof alias !== 'string') continue;
      const matches = vehicleRows.filter((doc) => [doc.path.split('/')[1], doc.data._id, doc.data.vehicleId].includes(alias));
      if (matches.length > 1) throw new DomainCommandError('ERASURE_SHARED_VEHICLE_ALIAS', '기기 식별 연결 중복을 먼저 정리해야 합니다.', 503);
      legacyVehicles.add(alias);
    }
  }
  // Repairs/self-checks refer to original vehicle document IDs, not QR codes.
  for (const doc of inventory.documents) {
    const scope = scoped(doc.path);
    if (!scope) {
      const [root, id] = doc.path.split('/');
      if (doc.path.split('/').length === 2) {
        if (root === 'users' && legacyUserIds.has(id!)) { paths.add(doc.path); continue; }
        if (['guardians', 'user_welfare_reports', 'welfare_tasks'].includes(root!) &&
            (legacyUserIdentity.has(String(doc.data.userId)) || root === 'guardians' && doc.data.firebaseUid === uid)) { paths.add(doc.path); continue; }
        if (root === 'selfChecks' && legacyVehicles.has(String(doc.data.vehicleId))) { paths.add(doc.path); continue; }
        if (root === 'vehicles' && legacyVehicles.has(id!)) { redactDocuments.push({ path: doc.path, data: redactLegacyRecord(doc.data, 'legacy_vehicle'), mode: 'legacy_vehicle' }); continue; }
        if (root === 'repairs' && legacyVehicles.has(String(doc.data.vehicleId))) { redactDocuments.push({ path: doc.path, data: redactLegacyRecord(doc.data, 'legacy_repair'), mode: 'legacy_repair' }); continue; }
        if (root === 'repairStationsLegacy' && doc.data.firebaseUid === uid) { redactDocuments.push({ path: doc.path, data: redactLegacyRecord(doc.data, 'legacy_station'), mode: 'legacy_station' }); continue; }
        if (root === 'admins' && doc.data.id === uid) { paths.add(doc.path); continue; }
      }
      if (doc.path === `authzIndex/${uid}` || doc.path.startsWith(`authzIndex/${uid}/`)) paths.add(doc.path);
      else if (containsIdentity(doc.data, new Set([uid]))) throw new DomainCommandError('ERASURE_LEGACY_ADAPTER_REQUIRED', '이전 시스템 개인정보 정리 검증이 필요합니다.', 503);
      continue;
    }
    const personIds = personByTenant.get(scope.tenant) ?? new Set<string>();
    const owned = (['people', 'privatePeople'].includes(scope.collection) && personIds.has(scope.id)) ||
      containsIdentity(doc.data, personIds) ||
      scope.collection === 'appInstallations' && doc.data.firebase_uid === uid ||
      scope.collection === 'commandIdempotency' && doc.data.actor_uid === uid ||
      scope.collection === 'trips' && installations.has(`tenants/${scope.tenant}/appInstallations/${String(doc.data.installation_id)}`);
    // Staff actor identity is not ownership of the beneficiary's repair/ledger.
    // Keep the institution's other-person record, replacing only the deleted UID.
    if (!owned && containsIdentity(doc.data, new Set([uid])) && scope.collection !== 'memberships') {
      if (!sensitiveCollections.has(scope.collection) && scope.collection !== 'repairs') throw new DomainCommandError('ERASURE_SCHEMA_UNKNOWN', '작성자 식별 정보 정리 검증이 필요합니다.', 503);
      if (doc.data.tenant_id !== scope.tenant) throw new DomainCommandError('ERASURE_SCOPE_INVALID', '작성자 식별 기관 경계가 일치하지 않습니다.', 503);
      redactDocuments.push({ path: doc.path, data: redactActor(doc.data, uid) as Record<string, unknown> });
    }
    if (!owned || scope.collection === 'memberships') continue;
    if (doc.data.tenant_id !== scope.tenant) throw new DomainCommandError('ERASURE_SCOPE_INVALID', '삭제 대상 기관 경계가 일치하지 않습니다.', 503);
    if (!sensitiveCollections.has(scope.collection)) throw new DomainCommandError('ERASURE_SCHEMA_UNKNOWN', '삭제 대상 데이터 형식 검증이 필요합니다.', 503);
    paths.add(doc.path);
    if (scope.collection === 'trips') {
      const values = tripIds.get(scope.tenant) ?? new Set<string>(); values.add(scope.id); tripIds.set(scope.tenant, values);
    }
    if (scope.collection === 'repairWorkOrders' && personIds.has(String(doc.data.requester_person_id)) && doc.path.split('/').length === 4) {
      const fields: Record<string, unknown> = { schema_version: 1, expires_at_ms: request.repair_retention_until_ms };
      for (const key of ['status', 'billed_amount_krw', 'requested_amount_krw', 'public_funding_involved']) {
        const value = doc.data[key];
        if (typeof value === 'number' && Number.isFinite(value) || typeof value === 'boolean' ||
            key === 'status' && typeof value === 'string' && ['requested', 'scheduled', 'in_progress', 'repairer_submitted', 'completed', 'cancelled'].includes(value)) fields[key] = value;
      }
      // Do not copy issue_summary, IDs, actor fields, raw workItems or metadata.
      retainedRepairs.push({ path: `retainedRepairDisputes/${createHash('sha256').update(randomUUID()).digest('hex')}`, data: fields });
    }
  }
  // Remove descendants even if their leaf data does not repeat the identity.
  for (const doc of inventory.documents) if ([...paths].some((parent) => doc.path.startsWith(`${parent}/`))) paths.add(doc.path);
  const deleteObjects = inventory.objects.filter((object) => tripIds.get(object.tenantId)?.has(object.tripId));
  for (const object of deleteObjects) {
    const raw = object.path.startsWith(`telemetry/v2/tenants/${object.tenantId}/devices/`) && object.path.includes(`/trips/${object.tripId}/`);
    const manifest = object.path.startsWith(`telemetry-manifests/v2/tenants/${object.tenantId}/trips/${object.tripId}/`);
    if (object.bucket !== 'soo-ri-telemetry-raw' || (!raw && !manifest) || !/^\d+$/.test(object.generation) || object.path.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new DomainCommandError('ERASURE_OBJECT_SCOPE_INVALID', '위치 원본 삭제 범위 검증이 필요합니다.', 503);
    }
  }
  const researchScope = { schema_version: 1 as const, firebase_uid: uid, generation: request.generation,
    legacy_device_ids: [...legacyVehicles].sort(), legacy_repair_ids: inventory.documents.filter((doc) => /^repairs\/[^/]+$/.test(doc.path) && legacyVehicles.has(String(doc.data.vehicleId))).map((doc) => doc.path.split('/')[1]!).sort() };
  return { researchExportScope: { ...researchScope, alias_inventory_hash: researchAliasHash(researchScope) }, deleteDocuments: [...paths].sort(), deleteObjects, retainedRepairs, redactDocuments: redactDocuments.filter((doc) => !paths.has(doc.path)) };
}

export type ErasureExecutor = {
  writeRetainedRepair(path: string, data: Record<string, unknown>): Promise<void>;
  redactDocument(path: string, data: Record<string, unknown>, mode?: 'legacy_vehicle' | 'legacy_repair' | 'legacy_station'): Promise<void>;
  deleteExactObject(object: ErasureObject): Promise<void>;
  deleteDocument(path: string): Promise<void>;
  verifyAbsent(plan: ErasurePlan): Promise<void>;
};
export async function executeAccountErasure(plan: ErasurePlan, executor: ErasureExecutor) {
  for (const record of plan.retainedRepairs) await executor.writeRetainedRepair(record.path, record.data);
  for (const record of plan.redactDocuments) await executor.redactDocument(record.path, record.data, record.mode);
  // Never erase trip ownership metadata before exact-generation GPS erasure succeeds.
  for (const object of plan.deleteObjects) await executor.deleteExactObject(object);
  for (const path of [...plan.deleteDocuments].sort((a, b) => b.split('/').length - a.split('/').length)) await executor.deleteDocument(path);
  await executor.verifyAbsent(plan);
}
