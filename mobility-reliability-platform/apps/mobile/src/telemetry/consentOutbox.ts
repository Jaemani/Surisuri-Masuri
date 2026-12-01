export const PRECISE_LOCATION_POLICY_VERSION = '2026-10-15';
export type PendingConsentRevocation = { uid: string; idempotencyKey: string; policyVersion: string };
export type ConsentOutboxStorage = {
  read(): Promise<PendingConsentRevocation | null>;
  write(value: PendingConsentRevocation): Promise<void>;
  remove(key: string): Promise<void>;
};
export async function queueConsentRevocation(storage: ConsentOutboxStorage, uid: string, createKey: () => string) {
  const existing = await storage.read();
  if (existing) {
    if (existing.uid !== uid) throw new Error('CONSENT_ACCOUNT_MISMATCH');
    return existing;
  }
  const entry = { uid, idempotencyKey: createKey(), policyVersion: PRECISE_LOCATION_POLICY_VERSION };
  await storage.write(entry);
  return entry;
}
export async function flushConsentRevocation(storage: ConsentOutboxStorage, uid: string,
  isCurrent: () => boolean, send: (entry: PendingConsentRevocation) => Promise<void>) {
  const entry = await storage.read();
  if (!entry) return;
  if (entry.uid !== uid || !isCurrent()) throw new Error('CONSENT_ACCOUNT_MISMATCH');
  await send(entry);
  if (!isCurrent()) throw new Error('CONSENT_ACCOUNT_MISMATCH');
  await storage.remove(entry.idempotencyKey);
}
