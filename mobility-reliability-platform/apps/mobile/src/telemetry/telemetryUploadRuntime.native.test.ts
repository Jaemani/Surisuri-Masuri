import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ materialize: vi.fn(), lease: vi.fn(), disposition: vi.fn(), tokens: vi.fn(), read: vi.fn(), revoked: vi.fn(), fetch: vi.fn() }));
vi.mock('./database', () => ({ materializeNextUploadBatch: mocks.materialize, leaseNextUploadBatch: mocks.lease, applyUploadDisposition: mocks.disposition }));
vi.mock('../product/firebaseRuntime.native', () => ({ getFirebaseTelemetryRequestTokens: mocks.tokens }));
vi.mock('./consentStorage', () => ({ isLocalConsentRevoked: mocks.revoked, consentOutboxStorage: { read: mocks.read } }));
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); vi.stubEnv('EXPO_PUBLIC_TELEMETRY_GATEWAY_BASE_URL', 'https://gateway.example'); vi.stubGlobal('fetch', mocks.fetch);
  mocks.read.mockResolvedValue(null); mocks.revoked.mockResolvedValue(false); mocks.materialize.mockResolvedValue({ kind: 'none' });
  mocks.lease.mockResolvedValue({ kind: 'committed', result: { kind: 'leased', lease: {
    clientBatchId: '80000000-0000-4000-8000-000000000001', sessionId: '80000000-0000-4000-8000-000000000002', sampleCount: 1, attemptCount: 1,
    leaseOwnerId: '80000000-0000-4000-8000-000000000003', leaseExpiresAt: '2026-10-15T00:10:00.000Z', body: '{}', bodySha256: 'a'.repeat(64),
  } } });
  mocks.tokens.mockResolvedValue({ idToken: 'token-a', appCheckToken: 'app-check' });
  mocks.disposition.mockResolvedValue(undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function harness() {
  const privacy = await import('./privacyRuntime'); const runtime = await import('./telemetryUploadRuntime.native');
  privacy.setTelemetryAccountAuthority('uid-a'); return { ...privacy, ...runtime };
}
describe('account-bound native upload runtime', () => {
  it('does not lease or authenticate while local consent revocation is pending', async () => {
    const runtime = await harness(); mocks.read.mockResolvedValue({ uid: 'uid-a', idempotencyKey: 'revoke-a', policyVersion: '2026-10-15' });
    await expect(runtime.requestTelemetryUpload()).resolves.toEqual({ kind: 'no_work' });
    expect(mocks.lease).not.toHaveBeenCalled(); expect(mocks.tokens).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('keeps uploads off after server revocation was acknowledged and the retry outbox is empty', async () => {
    const runtime = await harness(); mocks.revoked.mockResolvedValue(true);
    await expect(runtime.requestTelemetryUpload()).resolves.toEqual({ kind: 'no_work' });
    expect(mocks.lease).not.toHaveBeenCalled(); expect(mocks.tokens).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('passes the outbox owner UID to credential retrieval and never sends after a switch', async () => {
    const runtime = await harness(); let release!: (value: { idToken: string; appCheckToken: string }) => void;
    const pending = new Promise<{ idToken: string; appCheckToken: string }>((resolve) => { release = resolve; });
    mocks.tokens.mockReturnValue(pending);
    const run = runtime.requestTelemetryUpload();
    const outcome = expect(run).rejects.toThrow('TELEMETRY_ACCOUNT_CHANGED');
    await vi.waitFor(() => expect(mocks.tokens).toHaveBeenCalledWith(false, 'uid-a'));
    runtime.setTelemetryAccountAuthority('uid-b'); release({ idToken: 'old-token', appCheckToken: 'app-check' });
    await outcome; expect(mocks.fetch).not.toHaveBeenCalled(); expect(mocks.disposition).not.toHaveBeenCalled();
  });
  it('stop/revoke aborts an already in-flight transport and never applies its receipt to a new epoch', async () => {
    const runtime = await harness(); let signal: AbortSignal | undefined;
    mocks.fetch.mockImplementation(async (_url, init) => {
      signal = init.signal;
      return new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error('aborted'))));
    });
    const run = runtime.requestTelemetryUpload(); const outcome = expect(run).rejects.toThrow('TELEMETRY_ACCOUNT_CHANGED');
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce()); runtime.suspendTelemetryAuthority();
    expect(signal?.aborted).toBe(true); await outcome; expect(mocks.disposition).not.toHaveBeenCalled();
  });
});
