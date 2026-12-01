import { describe, expect, it } from 'vitest';
import { tenantForFirebaseUid } from './tenantRouting';
const canonical = '01a03b5d-d400-76ea-a478-7c676b7ca817';
describe('signed Firebase UID tenant routing', () => {
  it.each(['surisuri-review-beneficiary-v1', 'surisuri-review-repairer-v1'])('routes only reserved exact UID %s to the dedicated review tenant', (uid) => {
    expect(tenantForFirebaseUid(uid, canonical)).toBe('019a0180-1a10-7ef1-8e01-000000000001');
  });
  it.each([null, undefined, '', 'owner-firebase-uid', 'ordinary-user', 'surisuri-review-admin-v1', 'surisuri-review-beneficiary-v2', 'surisuri-review-beneficiary-v1-extra', 'prefix-surisuri-review-repairer-v1', 'SURISURI-REVIEW-BENEFICIARY-V1', ' surisuri-review-beneficiary-v1', 'surisuri-review-repairer-v1\n', 'surisuri-app-review-v1', '__proto__'])('preserves canonical production scope for nonreserved UID %s', (uid) => {
    expect(tenantForFirebaseUid(uid, canonical)).toBe(canonical);
  });
  it('preserves the existing configured canonical tenant rather than inventing an owner tenant', () => {
    expect(tenantForFirebaseUid('owner-firebase-uid', 'configured-canonical-tenant')).toBe('configured-canonical-tenant');
  });
});
