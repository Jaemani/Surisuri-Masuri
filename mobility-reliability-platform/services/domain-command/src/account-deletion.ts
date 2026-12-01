import { DomainCommandError } from './canonical.js';

export const DELETION_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
export const DELETION_LEASE_MS = 10 * 60 * 1000;
export type DeletionState = 'pending' | 'processing' | 'failed' | 'completed' | 'cancelled';
export type DeletionRequest = {
  schema_version: 1;
  firebase_uid: string;
  generation: number;
  state: DeletionState;
  requested_at_ms: number;
  due_at_ms: number;
  repair_retention_until_ms: number;
  updated_at_ms: number;
  attempts: number;
  lease_id?: string;
  lease_until_ms?: number;
  retry_at_ms?: number;
  failure_code?: string;
  completed_at_ms?: number;
};

/** Calendar months, clamped to the last day, rather than an invented 90-day rule. */
export function repairRetentionUntil(requestedAt: number): number {
  // Policy is expressed in the operator's Asia/Seoul calendar.
  const seoulOffset = 9 * 60 * 60 * 1000;
  const date = new Date(requestedAt + seoulOffset);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 3, 1,
    date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target.getTime() - seoulOffset;
}

export function assertRecentAuthentication(authTimeSeconds: number, now: number) {
  const age = now - authTimeSeconds * 1000;
  if (!Number.isFinite(age) || age < -60_000 || age > 5 * 60_000) {
    throw new DomainCommandError('RECENT_AUTH_REQUIRED', '휴대폰 인증을 다시 한 뒤 탈퇴를 요청해 주세요.', 401);
  }
}

export function validateDeletionRequest(record: DeletionRequest, uid: string): DeletionRequest {
  if (record.schema_version !== 1 || record.firebase_uid !== uid ||
      !['pending', 'processing', 'failed', 'completed', 'cancelled'].includes(record.state) ||
      !Number.isSafeInteger(record.generation) || record.generation < 1 ||
      !Number.isSafeInteger(record.attempts) || record.attempts < 0 ||
      !Number.isFinite(record.requested_at_ms) ||
      record.due_at_ms !== record.requested_at_ms + DELETION_GRACE_MS ||
      record.repair_retention_until_ms !== repairRetentionUntil(record.due_at_ms)) {
    throw new DomainCommandError('DELETION_RECORD_INVALID', '탈퇴 상태를 확인하지 못했습니다.', 500);
  }
  return record;
}

export function requestDeletion(uid: string, now: number, previous?: DeletionRequest): DeletionRequest {
  if (previous) {
    validateDeletionRequest(previous, uid);
    if (previous.state === 'completed') throw new DomainCommandError('ACCOUNT_DELETED', '이미 삭제된 계정입니다.', 410);
    // Repeated requests cannot push the seven-day deadline back.
    if (previous.state !== 'cancelled') return previous;
  }
  return { schema_version: 1, firebase_uid: uid, generation: (previous?.generation ?? 0) + 1,
    state: 'pending', requested_at_ms: now, due_at_ms: now + DELETION_GRACE_MS,
    repair_retention_until_ms: repairRetentionUntil(now + DELETION_GRACE_MS), updated_at_ms: now, attempts: 0 };
}

export function cancelDeletion(record: DeletionRequest, uid: string, now: number): DeletionRequest {
  validateDeletionRequest(record, uid);
  if (record.state === 'cancelled') return record;
  if (record.state !== 'pending' || now >= record.due_at_ms) {
    throw new DomainCommandError('DELETION_CANNOT_CANCEL', '삭제 처리가 시작되어 취소할 수 없습니다.', 409);
  }
  return { ...record, state: 'cancelled', updated_at_ms: now };
}

export function claimDeletion(record: DeletionRequest, now: number, leaseId: string): DeletionRequest | null {
  validateDeletionRequest(record, record.firebase_uid);
  if (now < record.due_at_ms || record.state === 'cancelled' || record.state === 'completed') return null;
  if (record.state === 'processing' && (record.lease_until_ms ?? Infinity) > now) return null;
  if (record.state === 'failed' && (record.retry_at_ms ?? Infinity) > now) return null;
  return { ...record, state: 'processing', lease_id: leaseId, lease_until_ms: now + DELETION_LEASE_MS,
    updated_at_ms: now, attempts: record.attempts + 1 };
}

export function finishDeletion(record: DeletionRequest, leaseId: string, now: number, failureCode?: string): DeletionRequest {
  if (record.state !== 'processing' || record.lease_id !== leaseId || (record.lease_until_ms ?? 0) <= now) {
    throw new DomainCommandError('DELETION_LEASE_LOST', '삭제 작업 잠금이 만료되었습니다.', 409);
  }
  const { lease_id: _id, lease_until_ms: _until, retry_at_ms: _retry, failure_code: _failure, ...rest } = record;
  return failureCode
    ? { ...rest, state: 'failed', updated_at_ms: now, failure_code: failureCode,
      retry_at_ms: now + Math.min(24 * 60 * 60_000, 60_000 * 2 ** Math.min(record.attempts, 10)) }
    : { ...rest, state: 'completed', updated_at_ms: now, completed_at_ms: now };
}

export function publicDeletionStatus(record: DeletionRequest | undefined) {
  return record ? { state: record.state, requestedAt: new Date(record.requested_at_ms).toISOString(),
    dueAt: new Date(record.due_at_ms).toISOString(),
    repairRetentionUntil: new Date(record.repair_retention_until_ms).toISOString() } : null;
}
