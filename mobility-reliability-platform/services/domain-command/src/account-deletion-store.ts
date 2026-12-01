import { randomUUID } from 'node:crypto';
import { getAppCheck } from 'firebase-admin/app-check';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { DomainCommandError } from './canonical.js';
import type { HttpRequestLike, HttpResponseLike } from './http.js';
import { assertRecentAuthentication, cancelDeletion, claimDeletion, finishDeletion, publicDeletionStatus,
  requestDeletion, validateDeletionRequest, type DeletionRequest } from './account-deletion.js';

const collection = 'accountDeletionRequests';
function adminApp() { return getApps().length ? getApp() : initializeApp(); }

export class AccountDeletionStore {
  constructor(private readonly db: Firestore) {}

  async status(uid: string) {
    const snapshot = await this.db.collection(collection).doc(uid).get();
    return snapshot.exists ? validateDeletionRequest(snapshot.data() as DeletionRequest, uid) : undefined;
  }

  async change(uid: string, action: 'request' | 'cancel', now: number) {
    const ref = this.db.collection(collection).doc(uid);
    return this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const previous = snapshot.exists ? snapshot.data() as DeletionRequest : undefined;
      if (action === 'cancel' && !previous) throw new DomainCommandError('DELETION_NOT_FOUND', '탈퇴 요청이 없습니다.', 404);
      const next = action === 'request' ? requestDeletion(uid, now, previous) : cancelDeletion(previous!, uid, now);
      tx.set(ref, next);
      return next;
    });
  }

  async claim(uid: string, now: number) {
    const leaseId = randomUUID();
    const ref = this.db.collection(collection).doc(uid);
    return this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) return null;
      const next = claimDeletion(snapshot.data() as DeletionRequest, now, leaseId);
      if (next) tx.set(ref, next);
      return next;
    });
  }

  async finish(uid: string, leaseId: string, now: number, failureCode?: string) {
    const ref = this.db.collection(collection).doc(uid);
    const next = await this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) throw new DomainCommandError('DELETION_LEASE_LOST', '탈퇴 작업이 없습니다.', 409);
      const next = finishDeletion(snapshot.data() as DeletionRequest, leaseId, now, failureCode);
      tx.set(ref, next);
      return next;
    });
    if (!failureCode) {
      // No permanent UID tombstone or identifying target manifest after Auth erasure.
      // Delete children first: a provider failure leaves a completed parent for retry.
      await this.db.recursiveDelete(ref.collection('erasurePlans'));
      await this.db.recursiveDelete(ref.collection('exportErasure'));
      await ref.delete();
    }
    return next;
  }

  async cleanupCompleted() {
    const page = await this.db.collection(collection).where('state', '==', 'completed').limit(100).get();
    for (const doc of page.docs) {
      validateDeletionRequest(doc.data() as DeletionRequest, doc.id);
      await this.db.recursiveDelete(doc.ref.collection('erasurePlans'));
      await this.db.recursiveDelete(doc.ref.collection('exportErasure'));
      await doc.ref.delete();
    }
    return page.size;
  }

  async assertLease(uid: string, leaseId: string, now: number) {
    const record = await this.status(uid);
    if (!record || record.state !== 'processing' || record.lease_id !== leaseId || (record.lease_until_ms ?? 0) <= now + 30_000) {
      throw new DomainCommandError('DELETION_LEASE_LOST', '삭제 작업 잠금이 만료되었습니다.', 409);
    }
  }

  async candidates(now: number) {
    // Bounded pages; an incomplete page never means a completed global purge.
    const base = this.db.collection(collection);
    const pages = await Promise.all([
      base.where('state', '==', 'pending').where('due_at_ms', '<=', now).limit(10).get(),
      base.where('state', '==', 'processing').where('lease_until_ms', '<=', now).limit(10).get(),
      base.where('state', '==', 'failed').where('retry_at_ms', '<=', now).limit(10).get(),
    ]);
    return pages.flatMap((snapshot) => snapshot.docs.map((doc) => validateDeletionRequest(doc.data() as DeletionRequest, doc.id)));
  }
}

type Identity = { uid: string; authTime: number };
export type DeletionDependencies = {
  store: Pick<AccountDeletionStore, 'status' | 'change'>;
  authenticate(idToken: string, appCheckToken: string): Promise<Identity>;
  now(): number;
  /** Only enable request after the production deletion adapter and scheduler are verified. */
  enabled: boolean;
};

export async function authenticateDeletion(idToken: string, appCheckToken: string): Promise<Identity> {
  const app = adminApp();
  const [identity] = await Promise.all([
    getAuth(app).verifyIdToken(idToken, true), getAppCheck(app).verifyToken(appCheckToken),
  ]);
  // No tenant/person fields from clients: orphan and unlinked Auth accounts can delete themselves.
  return { uid: identity.uid, authTime: identity.auth_time };
}

export async function accountDeletionHandler(req: HttpRequestLike, res: HttpResponseLike, overrides?: Partial<DeletionDependencies>) {
  try {
    if (req.method !== 'POST') throw new DomainCommandError('METHOD_NOT_ALLOWED', 'Only POST is supported.', 405);
    const header = (key: string) => {
      const value = req.headers[key];
      if (typeof value !== 'string' || value.includes(',')) throw new DomainCommandError('AUTH_REQUIRED', '인증이 필요합니다.', 401);
      return value;
    };
    const authorization = header('authorization');
    if (!/^Bearer\s+\S+$/.test(authorization)) throw new DomainCommandError('AUTH_REQUIRED', '인증이 필요합니다.', 401);
    const identity = await (overrides?.authenticate ?? authenticateDeletion)(authorization.slice(7), header('x-firebase-appcheck'));
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'action')) throw new DomainCommandError('INVALID_COMMAND', '잘못된 탈퇴 요청입니다.');
    const action = (body as { action?: unknown }).action;
    if (action !== 'status' && action !== 'request' && action !== 'cancel') throw new DomainCommandError('INVALID_COMMAND', '잘못된 탈퇴 요청입니다.');
    const store = overrides?.store ?? new AccountDeletionStore(getFirestore(adminApp()));
    if (action === 'status') return res.status(200).json({ deletion: publicDeletionStatus(await store.status(identity.uid)) });
    if (action === 'request' && !(overrides?.enabled ?? (process.env.ACCOUNT_DELETION_ENABLED === 'true' && process.env.ACCOUNT_ERASURE_INVENTORY_VERIFIED === 'true'))) {
      throw new DomainCommandError('DELETION_NOT_READY', '자동 삭제 기능을 준비 중입니다. 아직 탈퇴 요청은 접수되지 않았습니다.', 503);
    }
    const now = (overrides?.now ?? Date.now)();
    assertRecentAuthentication(identity.authTime, now);
    return res.status(200).json({ deletion: publicDeletionStatus(await store.change(identity.uid, action, now)) });
  } catch (error) {
    if (error instanceof DomainCommandError) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return res.status(500).json({ error: { code: 'DELETION_UNAVAILABLE', message: '탈퇴 상태를 확인하지 못했습니다. 다시 시도해 주세요.' } });
  }
}

/** Injected adapters must delete personal data BEFORE Firebase Auth and be idempotent. */
export async function runDeletionWorker(store: Pick<AccountDeletionStore, 'candidates' | 'claim' | 'finish' | 'assertLease'>,
  erasePersonalData: (request: DeletionRequest, assertLease: () => Promise<void>) => Promise<void>, now = Date.now,
  eraseAuth: (uid: string) => Promise<void> = async (uid) => {
    try { await getAuth(adminApp()).deleteUser(uid); }
    catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'auth/user-not-found') throw error;
    }
  }) {
  let completed = 0;
  let failed = 0;
  for (const candidate of await store.candidates(now())) {
    const request = await store.claim(candidate.firebase_uid, now());
    if (!request) continue;
    try {
      const assertLease = () => store.assertLease(request.firebase_uid, request.lease_id!, now());
      await assertLease();
      await erasePersonalData(request, assertLease);
      // Verify adapter returned before destroying the login principal.
      await assertLease();
      await eraseAuth(request.firebase_uid);
      await store.finish(request.firebase_uid, request.lease_id!, now());
      completed += 1;
    } catch {
      // Never store SDK error text: it can contain contact data or object paths.
      try { await store.finish(request.firebase_uid, request.lease_id!, now(), 'PERSONAL_DATA_ERASURE_INCOMPLETE'); }
      catch (error) { if (!(error instanceof DomainCommandError) || error.code !== 'DELETION_LEASE_LOST') throw error; }
      failed += 1;
    }
  }
  return { completed, failed };
}
