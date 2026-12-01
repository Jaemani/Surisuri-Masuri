import { describe, expect, test } from 'vitest';
import { assertRecentAuthentication, cancelDeletion, claimDeletion, DELETION_GRACE_MS, DELETION_LEASE_MS,
  finishDeletion, publicDeletionStatus, repairRetentionUntil, requestDeletion, validateDeletionRequest } from '../src/account-deletion.js';
import { accountDeletionHandler } from '../src/account-deletion-store.js';
import type { HttpResponseLike } from '../src/http.js';

const now = Date.parse('2026-10-15T02:00:00Z');
describe('seven-day automatic account deletion lifecycle', () => {
  test('uses exact seven-day grace and calendar-month repair retention', () => {
    const value = requestDeletion('self', now);
    expect(value.due_at_ms).toBe(now + DELETION_GRACE_MS);
    expect(value.repair_retention_until_ms).toBe(Date.parse('2027-01-22T02:00:00Z'));
    expect(repairRetentionUntil(Date.parse('2026-11-30T02:00:00Z'))).toBe(Date.parse('2027-02-28T02:00:00Z'));
    expect(repairRetentionUntil(Date.parse('2026-09-30T15:30:00Z'))).toBe(Date.parse('2026-12-31T15:30:00Z'));
  });
  test('retry cannot silently extend the deadline', () => {
    const value = requestDeletion('self', now);
    expect(requestDeletion('self', now + 500, value)).toEqual(value);
  });
  test('cannot read or cancel another UID', () => {
    expect(() => validateDeletionRequest(requestDeletion('other', now), 'self')).toThrow();
    expect(() => cancelDeletion(requestDeletion('other', now), 'self', now)).toThrow();
  });
  test('cancel before boundary, but not at boundary', () => {
    const value = requestDeletion('self', now);
    expect(cancelDeletion(value, 'self', value.due_at_ms - 1).state).toBe('cancelled');
    expect(() => cancelDeletion(value, 'self', value.due_at_ms)).toThrow();
  });
  test('cancelled requests cannot be claimed; new request has new generation', () => {
    const cancelled = cancelDeletion(requestDeletion('self', now), 'self', now + 1);
    expect(claimDeletion(cancelled, now + DELETION_GRACE_MS, 'lease')).toBeNull();
    expect(requestDeletion('self', now + 1000, cancelled).generation).toBe(2);
  });
  test('claim prevents concurrent worker and cancellation', () => {
    const value = requestDeletion('self', now);
    expect(claimDeletion(value, value.due_at_ms - 1, 'lease')).toBeNull();
    const claimed = claimDeletion(value, value.due_at_ms, 'lease')!;
    expect(claimDeletion(claimed, value.due_at_ms + 1, 'other')).toBeNull();
    expect(() => cancelDeletion(claimed, 'self', value.due_at_ms)).toThrow();
  });
  test('expired lease is recoverable but cannot be completed by stale worker', () => {
    const value = requestDeletion('self', now);
    const claimed = claimDeletion(value, value.due_at_ms, 'first')!;
    const replacement = claimDeletion(claimed, value.due_at_ms + DELETION_LEASE_MS, 'second')!;
    expect(replacement.attempts).toBe(2);
    expect(() => finishDeletion(replacement, 'first', replacement.updated_at_ms + 1)).toThrow();
    expect(() => finishDeletion(claimed, 'first', claimed.lease_until_ms!)).toThrow();
  });
  test('failure retries automatically, not completed/deactivated fiction', () => {
    const value = requestDeletion('self', now);
    const claimed = claimDeletion(value, value.due_at_ms, 'lease')!;
    const failed = finishDeletion(claimed, 'lease', value.due_at_ms + 1, 'ERASURE_INCOMPLETE');
    expect(failed.state).toBe('failed');
    expect(claimDeletion(failed, failed.retry_at_ms! - 1, 'retry')).toBeNull();
    expect(claimDeletion(failed, failed.retry_at_ms!, 'retry')?.state).toBe('processing');
  });
  test('completion cannot be restarted or expose internal worker fields', () => {
    const value = requestDeletion('self', now);
    const done = finishDeletion(claimDeletion(value, value.due_at_ms, 'lease')!, 'lease', value.due_at_ms + 1);
    expect(() => requestDeletion('self', now, done)).toThrow();
    expect(claimDeletion(done, done.completed_at_ms! + 1, 'lease')).toBeNull();
    expect(publicDeletionStatus(done)).not.toHaveProperty('firebase_uid');
    expect(publicDeletionStatus(done)).not.toHaveProperty('lease_id');
  });
  test('recent authentication rejects expired, malformed and future auth timestamps', () => {
    expect(() => assertRecentAuthentication(now / 1000 - 301, now)).toThrow();
    expect(() => assertRecentAuthentication(NaN, now)).toThrow();
    expect(() => assertRecentAuthentication(now / 1000 + 61, now)).toThrow();
    expect(() => assertRecentAuthentication(now / 1000, now)).not.toThrow();
  });
  test('corrupt due dates fail closed', () => {
    expect(() => validateDeletionRequest({ ...requestDeletion('self', now), due_at_ms: now }, 'self')).toThrow();
  });
});

function response() {
  const result: { code?: number; body?: unknown } = {};
  const res: HttpResponseLike = { status(code) { result.code = code; return res; }, json(body) { result.body = body; return body; } };
  return { result, res };
}
describe('account-deletion HTTP authorization', () => {
  const headers = { authorization: 'Bearer token', 'x-firebase-appcheck': 'attest' };
  function dependencies() {
    let record: ReturnType<typeof requestDeletion> | undefined;
    return { enabled: true, now: () => now, authenticate: async () => ({ uid: 'self', authTime: now / 1000 }),
      store: { status: async (uid: string) => { expect(uid).toBe('self'); return record; },
        change: async (uid: string, action: 'request' | 'cancel', time: number) => {
          expect(uid).toBe('self'); record = action === 'request' ? requestDeletion(uid, time, record) : cancelDeletion(record!, uid, time); return record;
        } } };
  }
  test('orphan account can request without tenant/membership', async () => {
    const { res, result } = response();
    await accountDeletionHandler({ method: 'POST', headers, body: { action: 'request' } }, res, dependencies());
    expect(result).toMatchObject({ code: 200, body: { deletion: { state: 'pending' } } });
  });
  test.each([{ action: 'request', uid: 'other' }, { action: 'request', tenantId: 'other' }, { action: 'delete-all' }])('rejects overposted body %j', async (body) => {
    const { res, result } = response(); await accountDeletionHandler({ method: 'POST', headers, body }, res, dependencies());
    expect(result.code).toBe(400);
  });
  test('missing AppCheck is rejected before mutation', async () => {
    const { res, result } = response(); await accountDeletionHandler({ method: 'POST', headers: { authorization: 'Bearer token' }, body: { action: 'request' } }, res, dependencies());
    expect(result.code).toBe(401);
  });
  test('unverified production cleanup never acknowledges request', async () => {
    const { res, result } = response(); await accountDeletionHandler({ method: 'POST', headers, body: { action: 'request' } }, res, { ...dependencies(), enabled: false });
    expect(result).toMatchObject({ code: 503, body: { error: { code: 'DELETION_NOT_READY' } } });
  });
});
