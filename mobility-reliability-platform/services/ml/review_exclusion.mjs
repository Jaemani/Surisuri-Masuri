const reviewTenant = '019a0180-1a10-7ef1-8e01-000000000001';
const reservedUids = new Set(['surisuri-review-beneficiary-v1', 'surisuri-review-repairer-v1']);
export const isReviewIdentity = (id, data = {}) =>
  String(id ?? '').startsWith('app-review-v1-') || reservedUids.has(id) || id === reviewTenant ||
  data.tenant_id === reviewTenant || data.tenantId === reviewTenant ||
  data.scopeTest === 'app-store-review' || data.scopeTest === 'reviewer' || data.exclude_from_model === true;

export function excludedReviewRecord(id, data, { devices, people, uids }) {
  const deviceId = data.vehicleId ?? data.device_id;
  const personId = data.personId ?? data.person_id ?? data.userId ?? data.user_id;
  const uid = data.firebaseUid ?? data.firebase_uid ?? data.actor_uid;
  return isReviewIdentity(id, data) || isReviewIdentity(deviceId) || devices.has(deviceId) ||
    isReviewIdentity(personId) || people.has(personId) || isReviewIdentity(uid) || uids.has(uid);
}
