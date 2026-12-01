import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTelemetryAccountAuthority } from './privacyRuntime';
import type { TelemetryCommandRepository } from '../product/repository';
const mocks = vi.hoisted(() => ({
  state: null as any, effects: [] as Array<() => () => void>, events: [] as string[],
  getActive: vi.fn(), stopSession: vi.fn(), startSession: vi.fn(),
  backgroundRunning: vi.fn(), stopBackground: vi.fn(), startBackground: vi.fn(),
  getPermission: vi.fn(), requestPermission: vi.fn(), watch: vi.fn(), remove: vi.fn(),
  pendingRevocation: null as any, upload: vi.fn(), appStateListener: null as null | ((state: string) => void),
}));
vi.mock('react', () => ({
  useState: (initial: unknown) => [mocks.state ?? initial, (update: any) => { mocks.state = typeof update === 'function' ? update(mocks.state ?? initial) : update; }],
  useCallback: (callback: unknown) => callback,
  useRef: (value: unknown) => ({ current: value }),
  useEffect: (effect: () => () => void) => { mocks.effects.push(effect); },
}));
vi.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: (_event: string, callback: (state: string) => void) => { mocks.appStateListener = callback; return { remove: vi.fn() }; } } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'idempotency-key-001' }));
vi.mock('expo-location', () => ({
  Accuracy: { High: 4 }, getForegroundPermissionsAsync: mocks.getPermission,
  requestForegroundPermissionsAsync: mocks.requestPermission,
  getBackgroundPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
  requestBackgroundPermissionsAsync: vi.fn(), hasServicesEnabledAsync: async () => true,
  watchPositionAsync: mocks.watch,
}));
vi.mock('./backgroundLocationRuntime', () => ({
  isBackgroundLocationAvailable: async () => true,
  isBackgroundLocationRunning: mocks.backgroundRunning,
  startBackgroundLocation: mocks.startBackground,
  stopBackgroundLocation: mocks.stopBackground,
}));
vi.mock('./database', () => ({
  getTelemetryDatabase: async () => ({}), getActiveTripSession: mocks.getActive,
  getPendingUploadCount: async () => 0, hasBackgroundTaskFailure: async () => false,
  clearBackgroundTaskFailure: async () => undefined,
  prepareTripSessionIdentity: async () => ({ clientSessionId: 'session-a', installationId: 'installation-a' }),
  startTripSession: mocks.startSession, stopTripSession: mocks.stopSession,
  appendLocationSample: vi.fn(), recordRejectedSample: vi.fn(),
}));
vi.mock('./telemetryUploadRuntime', () => ({ requestTelemetryUpload: mocks.upload }));
vi.mock('./tripEndOutbox', () => ({ flushTripEnds: async () => undefined, queueTripEnd: async () => undefined }));
vi.mock('./consentStorage', () => ({ isLocalConsentRevoked: async () => false, markLocalConsentGranted: async () => undefined, consentOutboxStorage: {
  read: async () => mocks.pendingRevocation,
  write: async (entry: unknown) => { mocks.pendingRevocation = entry; },
  remove: async () => { mocks.pendingRevocation = null; },
} }));
import { useTripRecorder } from './useTripRecorder';
const session = { sessionId: 'session-a', startedAt: '2026-10-15T00:00:00Z', endedAt: null, state: 'recording', nextEventSequence: 1, nextSampleSequence: 0, acceptedSampleCount: 0, rejectedSampleCount: 0, uploadEligibility: 'server_bound', serverTripId: 'trip-a', consentRevisionId: 'consent-a', lastSampleAt: null } as const;
function repository(): TelemetryCommandRepository {
  return {
    getOwnerUid: () => 'uid-a', getScope: () => ({ tenantId: 'tenant-a', deviceId: 'device-a', consentRevisionId: 'consent-a' }),
    manageConsent: vi.fn(async (action) => { mocks.events.push(action); }),
    registerInstallation: vi.fn(async () => { mocks.events.push('register'); }),
    startTrip: vi.fn(async () => { mocks.events.push('trip-start'); return { tenantId: 'tenant-a', deviceId: 'device-a', tripId: 'trip-a', installationId: 'installation-a', consentRevisionId: 'consent-a', clientSessionId: 'session-a' }; }),
    endTrip: vi.fn(async () => undefined),
  };
}
beforeEach(() => {
  vi.clearAllMocks(); mocks.state = null; mocks.effects = []; mocks.events = []; mocks.pendingRevocation = null;
  mocks.getActive.mockResolvedValue(null); mocks.stopSession.mockResolvedValue({ ...session, state: 'stopped' }); mocks.startSession.mockResolvedValue(session);
  mocks.backgroundRunning.mockResolvedValue(false); mocks.stopBackground.mockResolvedValue(undefined); mocks.startBackground.mockResolvedValue(undefined);
  mocks.getPermission.mockResolvedValue({ granted: false, status: 'undetermined', canAskAgain: true });
  mocks.requestPermission.mockImplementation(async () => { mocks.events.push('os-permission'); return { granted: true, status: 'granted' }; });
  mocks.watch.mockResolvedValue({ remove: mocks.remove }); mocks.upload.mockResolvedValue({ kind: 'no_work' }); setTelemetryAccountAuthority('uid-a');
});
afterEach(() => { vi.unstubAllGlobals(); });
describe('native GPS explicit start and restore', () => {
  it('retries pending coordinate uploads on the foreground interval without waiting for stop', async () => {
    let tick!: () => void;
    vi.stubGlobal('setInterval', vi.fn((callback: () => void) => { tick = callback; return 1; }));
    vi.stubGlobal('clearInterval', vi.fn());
    useTripRecorder(repository()); const cleanup = mocks.effects[0]();
    await vi.waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    mocks.upload.mockClear(); tick();
    await vi.waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    cleanup();
  });
  it('retries pending coordinate uploads when the app returns to the foreground', async () => {
    useTripRecorder(repository()); const cleanup = mocks.effects[0]();
    await vi.waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    mocks.upload.mockClear(); mocks.appStateListener?.('active');
    await vi.waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    cleanup();
  });
  it('cold restore stops an existing native task and never requests OS permission or resumes', async () => {
    mocks.getActive.mockResolvedValue(session); mocks.backgroundRunning.mockResolvedValue(true);
    useTripRecorder(repository()); const cleanup = mocks.effects[0]();
    await vi.waitFor(() => expect(mocks.state?.phase).toBe('ready_to_resume'));
    expect(mocks.stopBackground).toHaveBeenCalled(); expect(mocks.startBackground).not.toHaveBeenCalled();
    expect(mocks.requestPermission).not.toHaveBeenCalled(); expect(mocks.watch).not.toHaveBeenCalled(); cleanup();
  });
  it('only an explicit start grants consent and then requests OS permission', async () => {
    const telemetry = repository(); const recorder = useTripRecorder(telemetry);
    expect(telemetry.manageConsent).not.toHaveBeenCalled(); expect(mocks.requestPermission).not.toHaveBeenCalled();
    await recorder.start();
    expect(mocks.events).toEqual(['grant', 'os-permission', 'register', 'trip-start']);
    expect(mocks.startBackground).toHaveBeenCalledOnce(); expect(mocks.state.phase).toBe('recording');
  });
  it('background permission setting cannot start a paused or idle trip', async () => {
    const telemetry = repository(); const recorder = useTripRecorder(telemetry); await recorder.enableBackground();
    expect(mocks.requestPermission).not.toHaveBeenCalled(); expect(mocks.startBackground).not.toHaveBeenCalled();
  });
  it('revocation stops capture first and preserves an offline account-bound command', async () => {
    const telemetry = repository(); telemetry.manageConsent = vi.fn(async () => { mocks.events.push('revoke-network'); throw new Error('offline'); });
    mocks.stopBackground.mockImplementation(async () => { mocks.events.push('capture-off'); });
    mocks.getActive.mockResolvedValue(session);
    const recorder = useTripRecorder(telemetry); await recorder.revokeConsent();
    expect(mocks.events).toEqual(['capture-off', 'revoke-network']);
    expect(mocks.state.captureMode).toBeNull(); expect(mocks.state.phase).toBe('idle');
    expect(mocks.pendingRevocation).toMatchObject({ uid: 'uid-a', policyVersion: '2026-10-15' });
  });
  it('account switch while permission prompt is open cannot start a native recorder', async () => {
    mocks.requestPermission.mockImplementation(async () => { setTelemetryAccountAuthority('uid-b'); return { granted: true, status: 'granted' }; });
    const telemetry = repository(); const recorder = useTripRecorder(telemetry); await recorder.start();
    expect(telemetry.startTrip).not.toHaveBeenCalled(); expect(mocks.startBackground).not.toHaveBeenCalled(); expect(mocks.watch).not.toHaveBeenCalled();
  });
  it('revocation during a slow grant prevents even the subsequent OS permission prompt', async () => {
    let release!: () => void; const telemetry = repository();
    telemetry.manageConsent = vi.fn(async (action) => { if (action === 'grant') await new Promise<void>((resolve) => { release = resolve; }); });
    const recorder = useTripRecorder(telemetry); const starting = recorder.start();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    await recorder.revokeConsent(); release(); await starting;
    expect(mocks.requestPermission).not.toHaveBeenCalled(); expect(telemetry.startTrip).not.toHaveBeenCalled(); expect(mocks.startBackground).not.toHaveBeenCalled();
  });
});
