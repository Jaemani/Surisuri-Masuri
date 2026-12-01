/** Candidate scope only. The authenticated server still verifies tenant membership. */
export function tenantForFirebaseUid(firebaseUid: string | null | undefined, canonicalTenantId: string): string {
  return firebaseUid === 'surisuri-review-beneficiary-v1' || firebaseUid === 'surisuri-review-repairer-v1'
    ? '019a0180-1a10-7ef1-8e01-000000000001'
    : canonicalTenantId;
}
