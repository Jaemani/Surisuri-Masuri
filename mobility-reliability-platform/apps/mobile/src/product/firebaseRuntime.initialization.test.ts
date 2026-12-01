import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null as any }, listeners: [] as Array<(user: any) => unknown>,
  stop: vi.fn(), select: vi.fn(), erase: vi.fn(), token: vi.fn(), fetch: vi.fn(), unsubscribe: vi.fn(), signOut: vi.fn(), send: vi.fn(), confirm: vi.fn(),
  slots: [] as any[], cursor: 0, pending: [] as Array<() => void>, writes: 0,
}));
vi.mock('react', () => {
  const same = (a: unknown[], b: unknown[]) => a?.length === b?.length && a.every((v, i) => v === b[i]);
  const memo = (create: () => unknown, deps: unknown[]) => {
    const i = mocks.cursor++, slot = mocks.slots[i];
    if (!slot || !same(slot.deps, deps)) mocks.slots[i] = { value: create(), deps };
    return mocks.slots[i].value;
  };
  return {
    useMemo: memo, useCallback: (fn: unknown, deps: unknown[]) => memo(() => fn, deps),
    useRef: (initial: unknown) => memo(() => ({ current: initial }), []),
    useState: (initial: unknown) => {
      const i = mocks.cursor++;
      if (!(i in mocks.slots)) mocks.slots[i] = { value: initial };
      return [mocks.slots[i].value, (value: unknown) => { mocks.writes++; mocks.slots[i].value = typeof value === 'function' ? value(mocks.slots[i].value) : value; }];
    },
    useEffect: (effect: () => unknown, deps: unknown[]) => {
      const i = mocks.cursor++, slot = mocks.slots[i];
      if (!slot || !same(slot.deps, deps)) {
        mocks.pending.push(() => { slot?.cleanup?.(); mocks.slots[i].cleanup = effect(); });
        mocks.slots[i] = { deps };
      }
    },
  };
});
vi.mock('@react-native-firebase/app', () => ({ getApp: () => ({}) }));
vi.mock('@react-native-firebase/auth', () => ({
  getAuth: () => mocks.auth,
  onAuthStateChanged: (_auth: unknown, callback: (user: any) => unknown) => { mocks.listeners.push(callback); return mocks.unsubscribe; },
  signInWithPhoneNumber: mocks.send, signOut: mocks.signOut,
}));
vi.mock('@react-native-firebase/app-check', () => ({
  getToken: mocks.token, initializeAppCheck: () => ({}),
  ReactNativeFirebaseAppCheckProvider: class { configure() {} },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'fixture-idempotency' }));
vi.mock('../telemetry/backgroundLocationRuntime', () => ({ stopBackgroundLocation: mocks.stop }));
vi.mock('../telemetry/database', () => ({ selectTelemetryAccount: mocks.select, eraseLocalTelemetryForWithdrawal: mocks.erase }));
let hook: typeof import('./firebaseRuntime.native').useProductRuntime;
let authority: typeof import('../telemetry/privacyRuntime');
const never = () => new Promise<never>(() => undefined);
const user = (uid: string) => ({ uid, getIdToken: vi.fn(async () => `fixture-${uid}`) });
const reply = (deletion: unknown = null) => ({ ok: true, json: async () => ({ deletion }) });
function render() {
  mocks.cursor = 0; const value = hook();
  const effects = mocks.pending.splice(0); effects.forEach((effect) => effect());
  return value;
}
function dispose() { for (const slot of mocks.slots) slot?.cleanup?.(); }
async function emit(value: any) { mocks.auth.currentUser = value; void mocks.listeners.at(-1)!(value); await vi.dynamicImportSettled(); }
async function deadline() { await vi.advanceTimersByTimeAsync(60_000); }
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks(); vi.useFakeTimers(); vi.stubGlobal('__DEV__', false);
  mocks.auth.currentUser = null; mocks.listeners = []; mocks.slots = []; mocks.cursor = 0; mocks.pending = []; mocks.writes = 0;
  mocks.stop.mockResolvedValue(undefined); mocks.select.mockResolvedValue(undefined); mocks.erase.mockResolvedValue(undefined);
  mocks.token.mockResolvedValue({ token: 'fixture-app-attestation' }); mocks.fetch.mockResolvedValue(reply());
  mocks.signOut.mockImplementation(async () => { mocks.auth.currentUser = null; });
  mocks.send.mockResolvedValue({ confirm: mocks.confirm }); mocks.confirm.mockResolvedValue(null);
  vi.stubGlobal('fetch', mocks.fetch);
  ({ useProductRuntime: hook } = await import('./firebaseRuntime.native'));
  authority = await import('../telemetry/privacyRuntime'); authority.setTelemetryAccountAuthority(null);
});
afterEach(() => { dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('actual native runtime initialization lifecycle', () => {
  it('bounds a hung phone-code send after the signed-out initialization watchdog has cleared', async () => {
    render(); await emit(null); mocks.send.mockImplementationOnce(never);
    const request = render().sendVerificationCode('01012345678', true); await deadline();
    expect(render().phase).toBe('signed_out'); expect(render().error).toContain('지연'); await request;
  });
  it('bounds hung code confirmation after signed-out initialization completed', async () => {
    render(); await emit(null); await render().sendVerificationCode('01012345678', true);
    mocks.confirm.mockImplementationOnce(never); const request = render().confirmVerificationCode('123456'); await deadline();
    expect(render().phase).toBe('verification_sent'); expect(render().error).toContain('지연'); await request;
  });
  it('initializes the real SDK currentUser after successful code confirmation without a new Auth event', async () => {
    render(); await emit(null); await render().sendVerificationCode('01012345678', true);
    mocks.confirm.mockImplementationOnce(async () => { const a = user('a'); mocks.auth.currentUser = a; return { user: a }; });
    await render().confirmVerificationCode('123456'); render(); await vi.dynamicImportSettled();
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('a');
  });
  it('does not let an old send result replace a newer authenticated ready state', async () => {
    let finish!: (value: unknown) => void;
    render(); await emit(null); mocks.send.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const request = render().sendVerificationCode('01012345678', true); await emit(user('b'));
    finish({ confirm: mocks.confirm }); await request;
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('b');
  });
  it('does not let an old confirmation failure replace a newer Auth event and ready account', async () => {
    let fail!: (error: Error) => void;
    render(); await emit(null); await render().sendVerificationCode('01012345678', true);
    mocks.confirm.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    const request = render().confirmVerificationCode('123456'); await emit(user('b'));
    fail(new Error('fixture-old-confirm-failure')); await request;
    expect(render().phase).toBe('ready'); expect(render().error).toBeNull(); expect(authority.currentTelemetryAccount()).toBe('b');
  });
  it('keeps a newer authenticated session when old confirmation resolves without changing the SDK account', async () => {
    let finish!: (value: unknown) => void;
    render(); await emit(null); await render().sendVerificationCode('01012345678', true);
    mocks.confirm.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const request = render().confirmVerificationCode('123456'); await emit(user('b'));
    finish({ user: user('a') }); await request;
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('b');
  });
  it('fails closed if an uncancellable stale SDK confirm itself replaces the actual account without an Auth event', async () => {
    let finish!: (value: unknown) => void;
    render(); await emit(null); await render().sendVerificationCode('01012345678', true);
    mocks.confirm.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const request = render().confirmVerificationCode('123456'); await emit(user('b'));
    const stale = user('a'); mocks.auth.currentUser = stale; finish({ user: stale }); await request;
    expect(render().phase).toBe('error'); expect(render().repository).toBeNull();
    expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('ignores stale Auth callbacks that do not match the actual current SDK UID', async () => {
    render(); await emit(user('b')); void mocks.listeners.at(-1)!(user('a')); await vi.dynamicImportSettled();
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('b');
  });
  it('ignores stale phone-code delivery after the user resets verification', async () => {
    let finish!: (value: unknown) => void;
    render(); await emit(null); mocks.send.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const request = render().sendVerificationCode('01012345678', true); render().resetVerification();
    finish({ confirm: mocks.confirm }); await request;
    expect(render().phase).toBe('signed_out'); expect(render().error).toBeNull();
  });
  it.each(['owner-firebase-uid', 'surisuri-review-beneficiary-v1', 'surisuri-review-repairer-v1'])('routes repository candidate scope for %s without changing identity or authenticated API/GPS guards', async (uid) => {
    render(); await emit(user(uid));
    const repository = render().repository!;
    const options = (repository as any).options;
    const expectedTenant = uid === 'owner-firebase-uid' ? '01a03b5d-d400-76ea-a478-7c676b7ca817' : '019a0180-1a10-7ef1-8e01-000000000001';
    expect(repository.constructor.name).toBe('FirebaseProductRepository');
    expect(options.tenantId).toBe(expectedTenant); expect(options.ownerUid).toBe(uid);
    expect(repository.telemetry?.getOwnerUid?.()).toBe(uid); expect(repository.telemetry?.getScope()).toBeNull();
    expect(authority.acceptsExplicitCapture('fixture-trip')).toBe(false);
    mocks.fetch.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: { code: 'forbidden', message: 'fixture-server-denied' } }) });
    await expect(repository.getSnapshot()).rejects.toThrow(); // The real server response remains authoritative.
    expect(mocks.fetch).toHaveBeenLastCalledWith(expect.stringContaining(`/getMobileProductSnapshot?tenantId=${expectedTenant}`), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer fixture-${uid}`, 'X-Firebase-AppCheck': 'fixture-app-attestation' }),
    }));
  });
  it('revokes local authority immediately and does not let a hung capture-stop block explicit SDK logout forever', async () => {
    render(); await emit(user('a')); mocks.stop.mockImplementationOnce(never);
    const logout = render().signOut();
    expect(authority.currentTelemetryAccount()).toBeNull(); await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.signOut).toHaveBeenCalledOnce(); await logout;
  });
  it('accepts same-UID wrapper replacement in token and existing repository providers', async () => {
    render(); await emit(user('a'));
    const credentials = (render().repository as any).options;
    const replacement = user('a'); mocks.auth.currentUser = replacement;
    expect(await credentials.auth.getIdToken(false)).toBe('fixture-a');
    expect(replacement.getIdToken).toHaveBeenCalledOnce();
    expect(await credentials.appCheck.getToken(false)).toEqual({ token: 'fixture-app-attestation' });
    let finish!: (value: unknown) => void;
    mocks.token.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { getFirebaseRequestTokens } = await import('./firebaseRuntime.native');
    const request = getFirebaseRequestTokens(false);
    mocks.auth.currentUser = user('a'); finish({ token: 'fixture-refreshed-attestation' });
    expect(await request).toEqual({ idToken: 'fixture-a', appCheckToken: 'fixture-refreshed-attestation' });
  });
  it('rejects old A credentials and repository after A -> B -> signed-out -> new A login', async () => {
    render(); await emit(user('a')); const oldCredentials = (render().repository as any).options;
    let finish!: (value: unknown) => void;
    mocks.token.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { getFirebaseRequestTokens } = await import('./firebaseRuntime.native');
    const oldRequest = getFirebaseRequestTokens(false);
    await emit(user('b')); await emit(null); await emit(user('a'));
    finish({ token: 'fixture-old-a-attestation' });
    expect(await oldRequest).toEqual({ idToken: null, appCheckToken: null });
    expect(await oldCredentials.auth.getIdToken(false)).toBeNull();
    expect(await oldCredentials.appCheck.getToken(false)).toBeNull();
    expect(await (render().repository as any).options.auth.getIdToken(false)).toBe('fixture-a');
  });
  it('rejects an old telemetry status continuation after a new login for the same UID', async () => {
    render(); await emit(user('a'));
    let finish!: (value: unknown) => void;
    mocks.fetch.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { getFirebaseTelemetryRequestTokens } = await import('./firebaseRuntime.native');
    const old = getFirebaseTelemetryRequestTokens(false, 'a'); await vi.dynamicImportSettled();
    await emit(null); const replacement = user('a'); await emit(replacement);
    const requestsBeforeLateResult = replacement.getIdToken.mock.calls.length;
    finish(reply());
    expect(await old).toEqual({ idToken: null, appCheckToken: null });
    expect(replacement.getIdToken).toHaveBeenCalledTimes(requestsBeforeLateResult);
  });
  it('accepts an SDK token-refresh replacement wrapper for the same UID without a new Auth event', async () => {
    let finish!: () => void;
    mocks.stop.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(); await emit(user('a'));
    mocks.auth.currentUser = user('a'); // RNFB auth_id_token_changed/confirm replaces UserClass, not the session.
    finish(); await vi.dynamicImportSettled();
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('a');
  });
  it('bounds missing initial Auth callback instead of showing checking forever', async () => {
    render(); await deadline();
    expect(render().phase).toBe('error'); expect(render().repository).toBeNull();
    expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('bounds a hung native background-stop after successful phone authentication', async () => {
    mocks.stop.mockImplementation(never); render(); await emit(user('a')); await deadline();
    expect(render().phase).toBe('error'); expect(render().repository).toBeNull();
    expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('bounds hung App Check/token acquisition before deletion status fetch', async () => {
    mocks.token.mockImplementation(never); render(); await emit(user('a')); await deadline();
    expect(mocks.token).toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
    expect(render().phase).toBe('error'); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('bounds a status fetch that never settles even after abort', async () => {
    mocks.fetch.mockImplementation(never); render(); await emit(user('a')); await deadline();
    expect(mocks.fetch).toHaveBeenCalled(); expect(render().phase).toBe('error');
    expect(render().repository).toBeNull(); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('bounds a hung account database selection with no GPS authority', async () => {
    mocks.select.mockImplementation(never); render(); await emit(user('a')); await deadline();
    expect(render().phase).toBe('error'); expect(render().initializationStage).toBe('local_account');
    expect(mocks.fetch).not.toHaveBeenCalled(); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('shows fast status-server failure as a safe retryable error, not an infinite spinner', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: { message: 'fixture-provider-detail-must-not-leak' } }) });
    render(); await emit(user('a'));
    expect(render().phase).toBe('error'); expect(render().initializationStage).toBe('account_status');
    expect(render().error).toContain('계정 상태'); expect(render().error).not.toContain('fixture-provider');
    expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('does not silently discard AppCheck failure when confirm replaced the same-UID wrapper', async () => {
    let finish!: () => void;
    mocks.stop.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    mocks.token.mockRejectedValue(new Error('fixture-sdk-provider-secret-must-not-leak'));
    render(); await emit(user('a')); mocks.auth.currentUser = user('a'); finish(); await vi.dynamicImportSettled();
    expect(render().phase).toBe('error'); expect(render().initializationStage).toBe('identity_tokens');
    expect(render().error).toContain('보안 인증'); expect(render().error).not.toContain('fixture-sdk');
    expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('cannot commit a late successful result after initialization timed out', async () => {
    let finish!: (value: unknown) => void;
    mocks.fetch.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    render(); await emit(user('a')); await deadline(); finish(reply()); await vi.dynamicImportSettled();
    expect(render().phase).toBe('error'); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('cannot authorize from an older event for the same Firebase user object', async () => {
    let first!: (value: unknown) => void;
    mocks.fetch.mockImplementationOnce(() => new Promise((resolve) => { first = resolve; }));
    const a = user('a'); render(); await emit(a); await emit(a);
    expect(render().phase).toBe('ready');
    // A later sign-out must also fence the first still-pending event, even if a user object is reused.
    await emit(null); mocks.auth.currentUser = a; first(reply()); await vi.dynamicImportSettled();
    expect(render().phase).toBe('signed_out'); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('cannot set state or GPS authority after effect disposal', async () => {
    let finish!: (value: unknown) => void;
    mocks.fetch.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    render(); await emit(user('a')); dispose(); const writes = mocks.writes;
    finish(reply()); await vi.dynamicImportSettled();
    expect(mocks.writes).toBe(writes); expect(authority.currentTelemetryAccount()).toBeNull();
  });
  it('retries the actual initialization path without signing out or fabricating an Auth event', async () => {
    mocks.token.mockImplementationOnce(never); render(); await emit(user('a')); await deadline();
    expect(render().phase).toBe('error');
    const retry = (render() as ReturnType<typeof hook> & { retryInitialization?: () => void }).retryInitialization;
    expect(retry).toBeTypeOf('function'); retry!(); render(); await vi.dynamicImportSettled();
    expect(render().phase).toBe('ready'); expect(authority.currentTelemetryAccount()).toBe('a');
    expect(mocks.listeners).toHaveLength(2); expect(mocks.unsubscribe).toHaveBeenCalled();
  });
});
