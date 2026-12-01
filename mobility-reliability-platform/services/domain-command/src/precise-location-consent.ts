import { createHash } from 'node:crypto';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { assertIdempotencyKey, bodyHash, deterministicId, DomainCommandError, uuidV7 } from './canonical.js';
import { resolveActorContext, type HttpRequestLike, type HttpResponseLike } from './http.js';
import type { ActorContext } from './types.js';
import { activeWindow, timestampMillis } from './validity.js';

export const PRECISE_LOCATION_POLICY_VERSION = '2026-10-15';
export type ConsentCommand = { action: 'grant' | 'revoke'; policyVersion: string };
export type ConsentResult = { consent: { status: 'granted' | 'withdrawn'; revisionId: string; policyVersion: string } };
export function normalizeConsentCommand(body: unknown): ConsentCommand & { tenantId: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new DomainCommandError('INVALID_COMMAND', 'A consent command is required.');
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some((key) => !['tenantId', 'action', 'policyVersion'].includes(key)) ||
      typeof value.tenantId !== 'string' || !value.tenantId ||
      !['grant', 'revoke'].includes(String(value.action)) || value.policyVersion !== PRECISE_LOCATION_POLICY_VERSION) {
    throw new DomainCommandError('INVALID_CONSENT_POLICY', 'The current location disclosure must be accepted.');
  }
  return value as ConsentCommand & { tenantId: string };
}

export class PreciseLocationConsentStore {
  constructor(private readonly db: Firestore) {}
  async change(actor: ActorContext, command: ConsentCommand, idempotencyKey: string): Promise<ConsentResult> {
    if (!actor.personId || !actor.roles.includes('beneficiary') || !actor.appId) throw new DomainCommandError('BENEFICIARY_REQUIRED', 'Only the beneficiary can change their own location consent.', 403);
    const tenant = this.db.doc(`tenants/${actor.tenantId}`);
    const stateId = createHash('sha256').update(`${actor.personId}\u001fprecise_location`).digest('hex');
    const stateRef = tenant.collection('consentStates').doc(stateId);
    const idemRef = tenant.collection('commandIdempotency').doc(deterministicId('location_consent', idempotencyKey));
    const revisionId = uuidV7();
    const hash = bodyHash(command);
    return this.db.runTransaction(async (tx) => {
      const [existing, deletion, membership, tenantSnapshot, person, previous] = await Promise.all([
        tx.get(idemRef), tx.get(this.db.doc(`accountDeletionRequests/${actor.uid}`)),
        tx.get(tenant.collection('memberships').doc(actor.uid)), tx.get(tenant),
        tx.get(tenant.collection('people').doc(actor.personId!)), tx.get(stateRef),
      ]);
      if (deletion.exists && deletion.data()?.state !== 'cancelled') throw new DomainCommandError('ACCOUNT_DELETION_PENDING', 'Location consent cannot change during account deletion.', 403);
      const m = membership.data();
      const t = tenantSnapshot.data();
      if (!tenantSnapshot.exists || t?.tenant_id !== actor.tenantId || t.status !== 'active' ||
          Array.isArray(t.allowed_app_ids) && !t.allowed_app_ids.includes(actor.appId) ||
          !membership.exists || m?.tenant_id !== actor.tenantId || m.firebase_uid !== actor.uid ||
          m.person_id !== actor.personId || m.status !== 'active' || !Array.isArray(m.roles) || !m.roles.includes('beneficiary') ||
          !activeWindow(m.valid_from, m.valid_to, Date.now()) || !person.exists ||
          person.data()?.tenant_id !== actor.tenantId || person.data()?.person_id !== actor.personId ||
          person.data()?.status !== undefined && person.data()?.status !== 'active') {
        throw new DomainCommandError('BENEFICIARY_REQUIRED', 'An active beneficiary membership is required.', 403);
      }
      if (existing.exists) {
        const record = existing.data()!;
        if (record.actor_uid !== actor.uid || record.actor_app_id !== actor.appId || record.actor_person_id !== actor.personId || record.body_hash !== hash) throw new DomainCommandError('IDEMPOTENCY_CONFLICT', 'This consent command key was already used.', 409);
        return record.result as ConsentResult;
      }
      const now = Timestamp.now();
      const nowMillis = now.toMillis();
      const status = command.action === 'grant' ? 'granted' : 'withdrawn';
      let reuseRevisionId: string | undefined;
      if (command.action === 'grant' && previous.exists) {
        const state = previous.data()!;
        const invalid = () => new DomainCommandError('CONSENT_STATE_INVALID', 'Current location consent could not be verified.', 409);
        const validExpiry = (value: unknown) => value === undefined || value === null || timestampMillis(value) !== undefined;
        if (state.tenant_id !== actor.tenantId || state.person_id !== actor.personId || state.purpose_code !== 'precise_location' ||
            !['granted', 'withdrawn'].includes(state.status) || typeof state.current_revision_id !== 'string' ||
            !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(state.current_revision_id) ||
            timestampMillis(state.effective_at) === undefined || timestampMillis(state.effective_at)! > nowMillis || !validExpiry(state.expires_at)) throw invalid();
        const current = await tx.get(tenant.collection('consentRevisions').doc(state.current_revision_id));
        const revision = current.data();
        if (!current.exists || revision?.tenant_id !== actor.tenantId || revision.person_id !== actor.personId ||
            revision.purpose_code !== 'precise_location' || revision.consent_revision_id !== state.current_revision_id ||
            revision.status !== state.status || revision.policy_version !== state.policy_version || !validExpiry(revision.expires_at) ||
            state.status === 'granted' && (timestampMillis(revision.granted_at) === undefined || timestampMillis(revision.granted_at)! > nowMillis || revision.withdrawn_at !== undefined && revision.withdrawn_at !== null) ||
            state.status === 'withdrawn' && (timestampMillis(revision.withdrawn_at) === undefined || timestampMillis(revision.withdrawn_at)! > nowMillis)) throw invalid();
        if (state.status === 'granted' && state.policy_version === command.policyVersion &&
            activeWindow(state.effective_at, state.expires_at, nowMillis) && activeWindow(revision.granted_at, revision.expires_at, nowMillis)) {
          // A new manually started trip is new capture authority, not a consent
          // replacement: keep still-authorized offline batches on this revision.
          reuseRevisionId = state.current_revision_id;
        }
      }
      const result: ConsentResult = { consent: { status, revisionId: reuseRevisionId ?? revisionId, policyVersion: command.policyVersion } };
      const common = { schema_version: 1, tenant_id: actor.tenantId, person_id: actor.personId, purpose_code: 'precise_location', status,
        policy_version: command.policyVersion, effective_at: now, updated_at: now, actor_uid: actor.uid };
      if (!reuseRevisionId) {
        tx.create(tenant.collection('consentRevisions').doc(revisionId), { ...common, consent_revision_id: revisionId,
          granted_at: status === 'granted' ? now : null, withdrawn_at: status === 'withdrawn' ? now : null,
          previous_revision_id: previous.data()?.current_revision_id ?? null, expires_at: null });
        tx.set(stateRef, { ...common, current_revision_id: revisionId, expires_at: null });
      }
      tx.create(idemRef, { schema_version: 1, tenant_id: actor.tenantId, actor_uid: actor.uid, actor_app_id: actor.appId, actor_person_id: actor.personId,
        command_type: 'manage_precise_location_consent', body_hash: hash, result, created_at: now });
      return result;
    });
  }
}

type Dependencies = { resolveActor: typeof resolveActorContext; store: Pick<PreciseLocationConsentStore, 'change'> };
export async function managePreciseLocationConsentHandler(req: HttpRequestLike, res: HttpResponseLike, overrides?: Partial<Dependencies>) {
  try {
    if (req.method !== 'POST') throw new DomainCommandError('METHOD_NOT_ALLOWED', 'Only POST is supported.', 405);
    const header = (name: string) => { const value = req.headers[name]; return typeof value === 'string' && !value.includes(',') ? value : undefined; };
    const key = header('idempotency-key');
    assertIdempotencyKey(key);
    const auth = header('authorization');
    if (!auth || !/^Bearer\s+\S+$/.test(auth)) throw new DomainCommandError('AUTH_REQUIRED', 'Authentication is required.', 401);
    const appCheck = header('x-firebase-appcheck');
    if (!appCheck) throw new DomainCommandError('APP_CHECK_REQUIRED', 'App attestation is required.', 401);
    const { tenantId, ...command } = normalizeConsentCommand(req.body);
    const actor = await (overrides?.resolveActor ?? resolveActorContext)(auth.slice(7), appCheck, tenantId);
    const store = overrides?.store ?? new PreciseLocationConsentStore(getFirestore(getApps().length ? getApp() : initializeApp()));
    return res.status(200).json(await store.change(actor, command, key));
  } catch (error) {
    if (error instanceof DomainCommandError) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return res.status(500).json({ error: { code: 'CONSENT_UNAVAILABLE', message: 'Location consent could not be updated.' } });
  }
}
