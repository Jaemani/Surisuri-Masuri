import { getStorage } from 'firebase-admin/storage';
import { createHash } from 'node:crypto';
import { type Firestore, type CollectionReference } from 'firebase-admin/firestore';
import { DomainCommandError } from './canonical.js';
import { executeAccountErasure, planAccountErasure, redactActor, redactLegacyRecord, type ErasureDocument, type ErasureObject, type ErasurePlan } from './account-erasure-plan.js';
import type { DeletionRequest } from './account-deletion.js';
import { eraseManagedResearchExport, verifyManagedResearchReceipt } from './managed-research-erasure.js';

/** Disabled until legacy source / backup / export inventories are owner-verified. */
export async function eraseFirebaseAccountPersonalData(db: Firestore, request: DeletionRequest, assertLease: () => Promise<void>) {
  if (process.env.ACCOUNT_ERASURE_INVENTORY_VERIFIED !== 'true') throw new DomainCommandError('ERASURE_INVENTORY_INCOMPLETE', '삭제 대상 전체 검증이 필요합니다.', 503);
  // Truly lazy: verified phone-only orphan cleanup does not initialize/use GCS.
  let bucket: ReturnType<ReturnType<typeof getStorage>['bucket']> | undefined;
  const telemetryBucket = () => bucket ??= getStorage().bucket('soo-ri-telemetry-raw');
  const planRef = db.doc(`accountDeletionRequests/${request.firebase_uid}/erasurePlans/generation-${request.generation}`);
  const saved = await planRef.get();
  let plan: ErasurePlan;
  if (saved.exists) {
    const data = saved.data()!;
    if (data.firebase_uid !== request.firebase_uid || data.generation !== request.generation || data.schema_version !== 1 ||
        createHash('sha256').update(JSON.stringify(data.plan)).digest('hex') !== data.plan_hash) throw new DomainCommandError('ERASURE_PLAN_INVALID', '개인정보 삭제 대상 기록이 일치하지 않습니다.', 503);
    plan = data.plan as ErasurePlan;
  } else {
  const documents: ErasureDocument[] = [];
  async function scan(collection: CollectionReference, depth: number): Promise<void> {
    if (depth > 8) throw new DomainCommandError('ERASURE_SCAN_LIMIT', '삭제 대상 중첩 범위를 확인해야 합니다.', 503);
    let cursor: string | undefined;
    while (true) {
      const query = cursor ? collection.orderBy('__name__').startAfter(cursor).limit(200) : collection.orderBy('__name__').limit(200);
      const page = await query.get();
      for (const doc of page.docs) {
        documents.push({ path: doc.ref.path, data: doc.data() });
        if (documents.length > 20_000) throw new DomainCommandError('ERASURE_SCAN_LIMIT', '삭제 대상 페이지 처리 확장이 필요합니다.', 503);
        for (const child of await doc.ref.listCollections()) await scan(child, depth + 1);
      }
      if (page.size < 200) return;
      cursor = page.docs[page.docs.length - 1]!.id;
    }
  }
  // Read-only global inventory discovers multiple institutions and orphan identities.
  // Observed legacy source adapters are explicit; unknown identity-bearing roots fail closed.
  for (const collection of await db.listCollections()) {
    if (['accountDeletionRequests', 'retainedRepairDisputes', 'managedResearchExports'].includes(collection.id)) continue;
    await scan(collection, 1);
  }
  const preliminary = planAccountErasure(request, { documents, objects: [], inventoryComplete: true });
  const ownTrips = documents.filter((doc) => preliminary.deleteDocuments.includes(doc.path) &&
    /^tenants\/[^/]+\/trips\/[^/]+$/.test(doc.path));
  const objects: ErasureObject[] = [];
  for (const trip of ownTrips) {
    const [, tenantId, , tripId] = trip.path.split('/');
    const deviceId = trip.data.device_id;
    if (typeof deviceId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(deviceId) || !/^[A-Za-z0-9_-]+$/.test(tenantId!) || !/^[A-Za-z0-9_-]+$/.test(tripId!)) throw new DomainCommandError('ERASURE_OBJECT_SCOPE_INVALID', '주행 식별 범위를 확인해야 합니다.', 503);
    for (const prefix of [`telemetry/v2/tenants/${tenantId}/devices/${deviceId}/trips/${tripId}/`, `telemetry-manifests/v2/tenants/${tenantId}/trips/${tripId}/`]) {
      const [files, next] = await telemetryBucket().getFiles({ prefix, versions: true, autoPaginate: false, maxResults: 1000 });
      if (next) throw new DomainCommandError('ERASURE_SCAN_LIMIT', '위치 원본 페이지 처리 확장이 필요합니다.', 503);
      for (const file of files) {
        const [metadata] = await file.getMetadata();
        const generation = String(metadata.generation ?? '');
        if (!Number.isSafeInteger(Number(generation)) || Number(generation) <= 0) throw new DomainCommandError('ERASURE_OBJECT_SCOPE_INVALID', '객체 버전 검증이 필요합니다.', 503);
        objects.push({ bucket: telemetryBucket().name, path: file.name, generation, tenantId: tenantId!, tripId: tripId! });
      }
    }
  }
  plan = planAccountErasure(request, { documents, objects, inventoryComplete: true });
  // Persist ownership and exact generations BEFORE the first mutation. A retry
  // must not forget private records after a partially-deleted membership/trip.
  // Do not duplicate another beneficiary's data in this queue manifest.
  plan.redactDocuments = plan.redactDocuments.map(({ path, mode }) => ({ path, data: {}, ...(mode ? { mode } : {}) }));
  await assertLease();
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(planRef);
    if (existing.exists) throw new DomainCommandError('ERASURE_PLAN_CONFLICT', '삭제 대상 작업이 이미 생성되었습니다.', 409);
    tx.create(planRef, { schema_version: 1, firebase_uid: request.firebase_uid, generation: request.generation,
      plan, plan_hash: createHash('sha256').update(JSON.stringify(plan)).digest('hex') });
  });
  }
  if (plan.deleteObjects.length > 0) {
    const [bucketMetadata] = await telemetryBucket().getMetadata();
    // Provider soft-delete is retention too. Phone-only orphan accounts do not
    // depend on this provider after complete absence/ownership inventory.
    const softDelete = (bucketMetadata as { softDeletePolicy?: { retentionDurationSeconds?: string } }).softDeletePolicy;
    if (Number(softDelete?.retentionDurationSeconds ?? 0) !== 0) throw new DomainCommandError('ERASURE_STORAGE_RETENTION', '위치 원본 저장소 보존 정책 정리가 필요합니다.', 503);
  }
  // This dedicated server-only adapter owns managed exports; it must finish
  // before ANY destructive identity/legacy/GPS operation or Auth deletion.
  await eraseManagedResearchExport(db, request, plan.researchExportScope, assertLease);
  await executeAccountErasure(plan, {
    async writeRetainedRepair(path, data) { await assertLease(); await db.doc(path).set(data); },
    async redactDocument(path, _data, mode) {
      await assertLease();
      const ref = db.doc(path);
      await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (snapshot.exists) tx.set(ref, mode ? redactLegacyRecord(snapshot.data()!, mode) : redactActor(snapshot.data(), request.firebase_uid) as Record<string, unknown>);
      });
    },
    async deleteExactObject(object) {
      await assertLease();
      try { await telemetryBucket().file(object.path, { generation: object.generation }).delete({ ifGenerationMatch: Number(object.generation) }); }
      catch (error) { if (!error || typeof error !== 'object' || !('code' in error) || Number(error.code) !== 404) throw error; }
    },
    async deleteDocument(path) { await assertLease(); await db.doc(path).delete(); },
    async verifyAbsent(target) {
      await verifyManagedResearchReceipt(db, request, target.researchExportScope);
      for (const path of target.deleteDocuments) if ((await db.doc(path).get()).exists) throw new DomainCommandError('ERASURE_VERIFY_FAILED', '개인정보 정리가 완료되지 않았습니다.', 503);
      for (const object of target.deleteObjects) {
        const [exists] = await telemetryBucket().file(object.path, { generation: object.generation }).exists();
        if (exists) throw new DomainCommandError('ERASURE_VERIFY_FAILED', '위치 원본 정리가 완료되지 않았습니다.', 503);
      }
    },
  });
}

export async function purgeExpiredRepairDisputes(db: Firestore, now: number) {
  const snapshot = await db.collection('retainedRepairDisputes').where('expires_at_ms', '<=', now).limit(100).get();
  let purged = 0;
  for (const doc of snapshot.docs) {
    if (!/^retainedRepairDisputes\/[a-f0-9]{64}$/.test(doc.ref.path)) continue;
    await doc.ref.delete(); purged += 1;
  }
  return purged;
}
