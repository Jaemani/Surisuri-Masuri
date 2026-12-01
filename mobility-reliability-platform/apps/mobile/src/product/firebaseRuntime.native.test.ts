import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string; getIdToken: ReturnType<typeof vi.fn> } },
  configure: vi.fn(),
  getToken: vi.fn(async () => ({ token: 'attestation' })),
  signInWithPhoneNumber: vi.fn(async () => ({ confirm: vi.fn() })),
}));
vi.mock('@react-native-firebase/app', () => ({ getApp: () => ({}) }));
vi.mock('@react-native-firebase/auth', () => ({
  getAuth: () => mocks.auth, onAuthStateChanged: vi.fn(), signInWithPhoneNumber: mocks.signInWithPhoneNumber, signOut: vi.fn(),
}));
vi.mock('@react-native-firebase/app-check', () => ({
  getToken: mocks.getToken,
  initializeAppCheck: () => ({}),
  ReactNativeFirebaseAppCheckProvider: class { configure = mocks.configure; },
}));
vi.mock('expo-crypto', () => ({ randomUUID: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.auth.currentUser = { uid: 'user-a', getIdToken: vi.fn(async () => 'token-a') };
  vi.stubGlobal('__DEV__', false);
  vi.stubEnv('EXPO_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN', 'test-only-debug-token');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('native Firebase release authentication', () => {
  it('never calls phone Auth without an explicit true acknowledgement, including a missing runtime argument', async () => {
    const { requestPhoneVerification } = await import('./firebaseRuntime.native');
    for (const consent of [false, undefined, null, 'true', 1]) {
      expect(() => requestPhoneVerification(mocks.auth as never, '01012345678', consent as boolean)).toThrow('전화번호 인증 안내를 읽고 동의해 주세요.');
    }
    expect(mocks.signInWithPhoneNumber).not.toHaveBeenCalled();
  });
  it('only sends the normalized number after explicit phone Auth acknowledgement', async () => {
    const { requestPhoneVerification } = await import('./firebaseRuntime.native');
    await requestPhoneVerification(mocks.auth as never, '010-1234-5678', true);
    expect(mocks.signInWithPhoneNumber).toHaveBeenCalledWith(mocks.auth, '+821012345678');
  });
  it('ignores a configured debug provider in release', async () => {
    const { getFirebaseRequestTokens } = await import('./firebaseRuntime.native');
    await getFirebaseRequestTokens();
    expect(mocks.configure).toHaveBeenCalledWith({ android: { provider: 'playIntegrity' }, apple: { provider: 'appAttestWithDeviceCheckFallback' } });
  });
  it('does not return a previous account token after an account switch', async () => {
    let resolve: ((value: string) => void) | undefined;
    mocks.auth.currentUser!.getIdToken = vi.fn(() => new Promise<string>((done) => { resolve = done; }));
    const { getFirebaseRequestTokens } = await import('./firebaseRuntime.native');
    const previous = getFirebaseRequestTokens();
    mocks.auth.currentUser = { uid: 'user-b', getIdToken: vi.fn(async () => 'token-b') };
    await expect(getFirebaseRequestTokens()).resolves.toEqual({ idToken: 'token-b', appCheckToken: 'attestation' });
    resolve!('token-a');
    await expect(previous).resolves.toEqual({ idToken: null, appCheckToken: null });
  });
  it('does not request attestation while signed out', async () => {
    mocks.auth.currentUser = null;
    const { getFirebaseRequestTokens } = await import('./firebaseRuntime.native');
    await expect(getFirebaseRequestTokens()).resolves.toEqual({ idToken: null, appCheckToken: null });
    expect(mocks.getToken).not.toHaveBeenCalled();
  });
  it('never supplies new-account credentials to the previous account upload', async () => {
    mocks.auth.currentUser = { uid: 'user-b', getIdToken: vi.fn(async () => 'token-b') };
    const { getFirebaseTelemetryRequestTokens } = await import('./firebaseRuntime.native');
    await expect(getFirebaseTelemetryRequestTokens(false, 'user-a')).resolves.toEqual({ idToken: null, appCheckToken: null });
    expect(mocks.getToken).not.toHaveBeenCalled();
  });
  it('suppresses upload credentials during a pending account deletion', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ deletion: {
      state: 'pending', requestedAt: '2026-10-15T00:00:00Z', dueAt: '2026-10-22T00:00:00Z', repairRetentionUntil: '2027-01-22T00:00:00Z',
    } }) })));
    const { getFirebaseTelemetryRequestTokens } = await import('./firebaseRuntime.native');
    await expect(getFirebaseTelemetryRequestTokens(false, 'user-a')).resolves.toEqual({ idToken: null, appCheckToken: null });
  });
  it('fails closed when account changes during the deletion status check', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      mocks.auth.currentUser = { uid: 'user-b', getIdToken: vi.fn(async () => 'token-b') };
      return { ok: true, json: async () => ({ deletion: null }) };
    }));
    const { getFirebaseTelemetryRequestTokens } = await import('./firebaseRuntime.native');
    await expect(getFirebaseTelemetryRequestTokens(false, 'user-a')).resolves.toEqual({ idToken: null, appCheckToken: null });
    expect(mocks.auth.currentUser!.getIdToken).not.toHaveBeenCalled();
  });
});
