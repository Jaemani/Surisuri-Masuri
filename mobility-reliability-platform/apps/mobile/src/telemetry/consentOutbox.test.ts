import { describe, expect, it, vi } from 'vitest';
import { flushConsentRevocation, queueConsentRevocation, type ConsentOutboxStorage, type PendingConsentRevocation } from './consentOutbox';
function storage(initial: PendingConsentRevocation | null = null) {
  let value = initial;
  const adapter: ConsentOutboxStorage = { read: async () => value, write: async (entry) => { value = entry; }, remove: async (key) => { if (value?.idempotencyKey === key) value = null; } };
  return adapter;
}
describe('account-bound durable location revocation', () => {
  it('keeps the same command after offline failure and clears only after acknowledgement', async () => {
    const db = storage(); const entry = await queueConsentRevocation(db, 'uid-a', () => 'key-a');
    await expect(flushConsentRevocation(db, 'uid-a', () => true, async () => { throw new Error('offline'); })).rejects.toThrow('offline');
    expect(await queueConsentRevocation(db, 'uid-a', () => 'must-not-replace')).toEqual(entry);
    const send = vi.fn(async () => undefined);
    await flushConsentRevocation(db, 'uid-a', () => true, send);
    expect(send).toHaveBeenCalledWith(entry); expect(await db.read()).toBeNull();
  });
  it('never sends or acknowledges another UID pending command', async () => {
    const db = storage(); await queueConsentRevocation(db, 'uid-a', () => 'key-a'); const send = vi.fn();
    await expect(flushConsentRevocation(db, 'uid-b', () => true, send)).rejects.toThrow('CONSENT_ACCOUNT_MISMATCH');
    await expect(queueConsentRevocation(db, 'uid-b', () => 'key-b')).rejects.toThrow('CONSENT_ACCOUNT_MISMATCH');
    expect(send).not.toHaveBeenCalled(); expect((await db.read())?.uid).toBe('uid-a');
  });
  it('retains a successful but not-yet-acknowledged request if account changes in flight', async () => {
    const db = storage(); await queueConsentRevocation(db, 'uid-a', () => 'key-a'); let current = true;
    await expect(flushConsentRevocation(db, 'uid-a', () => current, async () => { current = false; })).rejects.toThrow('CONSENT_ACCOUNT_MISMATCH');
    expect(await db.read()).not.toBeNull();
  });
});
