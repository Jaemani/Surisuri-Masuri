import { describe, expect, it, vi } from 'vitest';
import { managePreciseLocationConsentHandler, normalizeConsentCommand, PRECISE_LOCATION_POLICY_VERSION, PreciseLocationConsentStore } from '../src/precise-location-consent.js';
import type { HttpRequestLike, HttpResponseLike } from '../src/http.js';
import type { ActorContext } from '../src/types.js';
const actor: ActorContext = { uid: 'user-a', tenantId: 'tenant-a', personId: 'person-a', appId: 'app-a', roles: ['beneficiary'] };
const body = { tenantId: actor.tenantId, action: 'grant', policyVersion: PRECISE_LOCATION_POLICY_VERSION };
function response() {
  const value = { status: 0, payload: undefined as unknown };
  const res: HttpResponseLike = { status(code) { value.status = code; return this; }, json(payload) { value.payload = payload; } };
  return { value, res };
}
const request: HttpRequestLike = { method: 'POST', body, headers: { authorization: 'Bearer auth', 'x-firebase-appcheck': 'attestation', 'idempotency-key': 'consent-command-1' } };
describe('precise location consent boundary', () => {
  it.each([{ ...body, personId: 'victim' }, { ...body, firebaseUid: 'victim' }, { ...body, policyVersion: 'old' }, { ...body, action: 'accept' }])('rejects scope overposting or a stale policy', (input) => {
    expect(() => normalizeConsentCommand(input)).toThrow();
  });
  it.each(['authorization', 'x-firebase-appcheck', 'idempotency-key'])('requires %s before executing', async (name) => {
    const { value, res } = response(); const change = vi.fn();
    const headers = { ...request.headers }; delete headers[name];
    await managePreciseLocationConsentHandler({ ...request, headers }, res, { store: { change }, resolveActor: async () => actor });
    expect(value.status).toBe(name === 'idempotency-key' ? 400 : 401); expect(change).not.toHaveBeenCalled();
  });
  it('uses the verified actor rather than client beneficiary identifiers', async () => {
    const { value, res } = response(); const result = { consent: { status: 'granted' as const, revisionId: 'revision-1', policyVersion: PRECISE_LOCATION_POLICY_VERSION } }; const change = vi.fn(async () => result);
    const resolveActor = vi.fn(async () => actor);
    await managePreciseLocationConsentHandler(request, res, { store: { change }, resolveActor });
    expect(resolveActor).toHaveBeenCalledWith('auth', 'attestation', 'tenant-a');
    expect(change).toHaveBeenCalledWith(actor, { action: 'grant', policyVersion: PRECISE_LOCATION_POLICY_VERSION }, 'consent-command-1');
    expect(value).toEqual({ status: 200, payload: result });
  });
  it('rejects guardians and repairers before any database operation', async () => {
    const store = new PreciseLocationConsentStore({} as never);
    for (const roles of [['guardian'], ['repairer']] as ActorContext['roles'][]) {
      await expect(store.change({ ...actor, roles }, { action: 'grant', policyVersion: PRECISE_LOCATION_POLICY_VERSION }, 'key')).rejects.toMatchObject({ code: 'BENEFICIARY_REQUIRED' });
    }
  });
});
