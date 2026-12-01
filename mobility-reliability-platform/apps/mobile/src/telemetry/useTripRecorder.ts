import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { AppState } from 'react-native';

import {
  isBackgroundLocationAvailable,
  isBackgroundLocationRunning,
  startBackgroundLocation,
  stopBackgroundLocation,
} from './backgroundLocationRuntime';
import { CaptureGuard } from './captureGuard';
import {
  appendLocationSample,
  clearBackgroundTaskFailure,
  getActiveTripSession,
  getPendingUploadCount,
  getTelemetryDatabase,
  hasBackgroundTaskFailure,
  prepareTripSessionIdentity,
  recordRejectedSample,
  startTripSession,
  stopTripSession,
  type TripSessionSummary,
} from './database';
import type { TelemetryCommandRepository } from '../product/repository';
import {
  toPermissionState,
  type LocationPermissionState,
} from './permissionState';
import {
  evaluateLocationSample,
  MAX_FUTURE_CLOCK_SKEW_MILLISECONDS,
} from './samplePolicy';
import { requestTelemetryUpload } from './telemetryUploadRuntime';
import * as Crypto from 'expo-crypto';
import { acceptsExplicitCapture, currentTelemetryAccount, enableExplicitCapture, suspendTelemetryAuthority, telemetryAuthorityGeneration } from './privacyRuntime';
import { PRECISE_LOCATION_POLICY_VERSION, flushConsentRevocation, queueConsentRevocation } from './consentOutbox';
import { consentOutboxStorage, isLocalConsentRevoked, markLocalConsentGranted } from './consentStorage';
import { flushTripEnds, queueTripEnd } from './tripEndOutbox';

export type { TripSessionSummary } from './database';

type RecorderPhase =
  | 'initializing'
  | 'idle'
  | 'ready_to_resume'
  | 'recording'
  | 'busy'
  | 'error';

export type CaptureMode = 'foreground' | 'background';

export type TripRecorderState = {
  phase: RecorderPhase;
  permission: LocationPermissionState;
  backgroundPermission: LocationPermissionState;
  backgroundAvailable: boolean;
  captureMode: CaptureMode | null;
  activeSession: TripSessionSummary | null;
  lastCompletedSession: TripSessionSummary | null;
  pendingUploadCount: number;
  errorCode:
    | 'database_unavailable'
    | 'location_services_disabled'
    | 'precise_location_consent_required'
    | 'capture_failed'
    | null;
};

const initialState: TripRecorderState = {
  phase: 'initializing',
  permission: 'checking',
  backgroundPermission: 'checking',
  backgroundAvailable: false,
  captureMode: null,
  activeSession: null,
  lastCompletedSession: null,
  pendingUploadCount: 0,
  errorCode: null,
};

const FOREGROUND_LOCATION_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.High,
  timeInterval: 5_000,
  distanceInterval: 5,
};

export function useTripRecorder(telemetry?: TelemetryCommandRepository) {
  const [state, setState] = useState<TripRecorderState>(initialState);
  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const captureGuardRef = useRef(new CaptureGuard());
  const lastAcceptedTimestampRef = useRef<number | null>(null);
  const isCurrentAccount = useCallback(() => !telemetry || Boolean(telemetry.getOwnerUid?.() && telemetry.getOwnerUid() === currentTelemetryAccount()), [telemetry]);
  const flushRevocation = useCallback(async () => {
    const uid = telemetry?.getOwnerUid?.();
    if (!uid || !telemetry?.manageConsent) return;
    await flushConsentRevocation(consentOutboxStorage, uid, isCurrentAccount,
      (entry) => telemetry.manageConsent!('revoke', entry.policyVersion, entry.idempotencyKey));
  }, [telemetry, isCurrentAccount]);

  const refreshRuntimeState = useCallback(async (recoverColdLaunch = false) => {
    const [
      permissionResponse,
      activeSession,
      pendingUploadCount,
      backgroundAvailable,
      backgroundTaskFailed,
    ] =
      await Promise.all([
        Location.getForegroundPermissionsAsync(),
        getActiveTripSession(),
        getPendingUploadCount(),
        isBackgroundLocationAvailable(),
        hasBackgroundTaskFailure(),
      ]);
    const [backgroundPermissionResponse, detectedBackgroundRunning] = backgroundAvailable
      ? await Promise.all([
          Location.getBackgroundPermissionsAsync(),
          isBackgroundLocationRunning(),
        ])
      : [null, false] as const;
    const normalizedBackgroundPermission = backgroundAvailable
      ? toPermissionState(backgroundPermissionResponse)
      : 'checking';
    let backgroundRunning = detectedBackgroundRunning;

    if (
      backgroundRunning &&
      (recoverColdLaunch || !activeSession || !acceptsExplicitCapture(activeSession.sessionId) || !isCurrentAccount() ||
        normalizedBackgroundPermission !== 'granted' ||
        backgroundTaskFailed)
    ) {
      await stopBackgroundLocation();
      backgroundRunning = false;
    }

    setState((current) => {
      const foregroundRunning = subscriptionRef.current !== null;
      const captureMode = activeSession
        ? backgroundRunning
          ? 'background'
          : foregroundRunning
            ? 'foreground'
            : null
        : null;
      return {
        ...current,
        phase: activeSession
          ? captureMode
            ? 'recording'
            : 'ready_to_resume'
          : 'idle',
        permission: toPermissionState(permissionResponse),
        backgroundPermission: normalizedBackgroundPermission,
        backgroundAvailable,
        captureMode,
        activeSession,
        lastCompletedSession: current.lastCompletedSession,
        pendingUploadCount,
        errorCode:
          backgroundTaskFailed ? 'capture_failed' : null,
      };
    });
  }, [isCurrentAccount]);

  const refreshPendingCount = useCallback(async () => {
    const pendingUploadCount = await getPendingUploadCount();
    setState((current) => ({ ...current, pendingUploadCount }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        await getTelemetryDatabase();
        if (cancelled) return;
        await refreshRuntimeState(true);
        await flushRevocation();
        if (telemetry) void flushTripEnds(telemetry).catch(() => undefined);
        void requestTelemetryUpload().then(refreshPendingCount).catch(() => undefined);
      } catch {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            phase: 'error',
            errorCode: 'database_unavailable',
          }));
        }
      }
    }

    void initialize();
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      void flushRevocation().catch(() => undefined);
      if (telemetry) void flushTripEnds(telemetry).catch(() => undefined);
      if (isCurrentAccount()) void requestTelemetryUpload().then(refreshPendingCount).catch(() => undefined);
      void refreshRuntimeState().catch(() => {
        setState((current) => ({ ...current, errorCode: 'capture_failed' }));
      });
    });
    // Native JavaScript timers do not wake a terminated app. While it is open,
    // retry durable privacy/lifecycle commands after a connection returns.
    const retryTimer = setInterval(() => {
      if (AppState.currentState !== 'active' || !isCurrentAccount()) return;
      void flushRevocation().then(async () => {
        if (telemetry) await flushTripEnds(telemetry);
      }).catch(() => undefined);
      void requestTelemetryUpload().then(refreshPendingCount).catch(() => undefined);
    }, 30_000);

    return () => {
      cancelled = true;
      clearInterval(retryTimer);
      appStateSubscription.remove();
      captureGuardRef.current.closeCapture();
      suspendTelemetryAuthority();
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
      void stopBackgroundLocation().catch(() => undefined);
    };
  }, [flushRevocation, isCurrentAccount, refreshPendingCount, refreshRuntimeState, telemetry]);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      const current = await Location.getForegroundPermissionsAsync();
      let normalized = toPermissionState(current);

      if (normalized === 'undetermined' || normalized === 'denied_can_ask') {
        normalized = toPermissionState(await Location.requestForegroundPermissionsAsync());
      }

      setState((stateBeforeRequest) => ({
        ...stateBeforeRequest,
        permission: normalized,
      }));
      return normalized === 'granted';
    } catch {
      setState((current) => ({ ...current, errorCode: 'capture_failed' }));
      return false;
    }
  }, []);

  const beginForegroundCapture = useCallback(
    async (session: TripSessionSummary) => {
      if (subscriptionRef.current) {
        throw new Error('CAPTURE_ALREADY_RUNNING');
      }

      const captureGeneration = captureGuardRef.current.openCapture();
      lastAcceptedTimestampRef.current = session.lastSampleAt
        ? Date.parse(session.lastSampleAt)
        : Date.parse(session.startedAt);
      let runtimeFailed = false;
      let subscription: Location.LocationSubscription;
      try {
        subscription = await Location.watchPositionAsync(
          FOREGROUND_LOCATION_OPTIONS,
          (location) => {
            if (!captureGuardRef.current.acceptsCallback(captureGeneration) || !acceptsExplicitCapture(session.sessionId) || !isCurrentAccount()) return;
            const evaluation = evaluateLocationSample(
              {
                latitude: location.coords.latitude,
                longitude: location.coords.longitude,
                timestamp: location.timestamp,
                accuracy: location.coords.accuracy,
                altitude: location.coords.altitude,
                speed: location.coords.speed,
                heading: location.coords.heading,
                isMockLocation: location.mocked ?? null,
              },
              {
                minimumTimestamp:
                  lastAcceptedTimestampRef.current === null
                    ? undefined
                    : lastAcceptedTimestampRef.current + 1,
                maximumTimestamp: Date.now() + MAX_FUTURE_CLOCK_SKEW_MILLISECONDS,
              },
            );

            if (evaluation.accepted) {
              lastAcceptedTimestampRef.current = evaluation.sample.timestamp;
            }

            writeQueueRef.current = writeQueueRef.current
              .then(async () => {
                if (!acceptsExplicitCapture(session.sessionId) || !isCurrentAccount()) return;
                if (evaluation.accepted) {
                  const activeSession = await appendLocationSample(
                    session.sessionId,
                    evaluation.sample,
                  );
                  const pendingUploadCount = await getPendingUploadCount();
                  setState((current) => ({ ...current, activeSession, pendingUploadCount }));
                } else {
                  const activeSession = await recordRejectedSample(
                    session.sessionId,
                    evaluation.reason,
                  );
                  const pendingUploadCount = await getPendingUploadCount();
                  setState((current) => ({ ...current, activeSession, pendingUploadCount }));
                }
              })
              .catch(() => {
                suspendTelemetryAuthority();
                captureGuardRef.current.closeCapture();
                subscriptionRef.current?.remove();
                subscriptionRef.current = null;
                setState((current) => ({
                  ...current,
                  phase: 'error',
                  captureMode: null,
                  errorCode: 'capture_failed',
                }));
              });
          },
          () => {
            if (!captureGuardRef.current.acceptsCallback(captureGeneration)) return;
            runtimeFailed = true;
            suspendTelemetryAuthority();
            captureGuardRef.current.closeCapture();
            subscriptionRef.current?.remove();
            subscriptionRef.current = null;
            setState((current) => ({
              ...current,
              phase: current.activeSession ? 'ready_to_resume' : 'error',
              captureMode: null,
              errorCode: 'capture_failed',
            }));
          },
        );
      } catch (error) {
        captureGuardRef.current.closeCapture();
        throw error;
      }

      if (runtimeFailed || !acceptsExplicitCapture(session.sessionId) || !isCurrentAccount()) {
        subscription.remove();
        throw new Error('LOCATION_WATCH_RUNTIME_FAILED');
      }

      subscriptionRef.current = subscription;
      setState((current) => ({
        ...current,
        phase: 'recording',
        captureMode: 'foreground',
        activeSession: session,
        errorCode: null,
      }));
    },
    [isCurrentAccount],
  );

  const beginCapture = useCallback(
    async (session: TripSessionSummary) => {
      const generation = telemetryAuthorityGeneration();
      if (!isCurrentAccount()) throw new Error('TELEMETRY_ACCOUNT_CHANGED');
      enableExplicitCapture(session.sessionId);
      if (!(await Location.hasServicesEnabledAsync())) {
        setState((current) => ({
          ...current,
          phase: current.activeSession ? 'ready_to_resume' : 'idle',
          captureMode: null,
          errorCode: 'location_services_disabled',
        }));
        throw new Error('LOCATION_SERVICES_DISABLED');
      }

      const backgroundAvailable = await isBackgroundLocationAvailable();
      const backgroundPermission = backgroundAvailable
        ? toPermissionState(await Location.getBackgroundPermissionsAsync())
        : 'checking';
      setState((current) => ({
        ...current,
        backgroundAvailable,
        backgroundPermission,
      }));

      if (!isCurrentAccount() || generation !== telemetryAuthorityGeneration()) throw new Error('CAPTURE_CANCELLED');

      if (backgroundAvailable && backgroundPermission === 'granted') {
        await clearBackgroundTaskFailure();
        await startBackgroundLocation();
        if (!isCurrentAccount() || generation !== telemetryAuthorityGeneration()) {
          await stopBackgroundLocation();
          throw new Error('CAPTURE_CANCELLED');
        }
        setState((current) => ({
          ...current,
          phase: 'recording',
          captureMode: 'background',
          activeSession: session,
          errorCode: null,
        }));
        return;
      }

      await beginForegroundCapture(session);
    },
    [beginForegroundCapture, isCurrentAccount],
  );

  const enableBackground = useCallback(async () => {
    // This setting never starts or resumes a stopped session.
    if (!state.activeSession || state.phase !== 'recording' || !acceptsExplicitCapture(state.activeSession.sessionId) || !isCurrentAccount()) return;
    if (!captureGuardRef.current.tryBeginOperation()) return;
    setState((current) => ({ ...current, phase: 'busy', errorCode: null }));

    try {
      if (!(await requestPermission())) {
        await refreshRuntimeState();
        return;
      }
      if (!(await isBackgroundLocationAvailable())) {
        await refreshRuntimeState();
        return;
      }

      const current = await Location.getBackgroundPermissionsAsync();
      const response = current.granted
        ? current
        : await Location.requestBackgroundPermissionsAsync();
      const backgroundPermission = toPermissionState(response);
      setState((beforeRequest) => ({
        ...beforeRequest,
        backgroundAvailable: true,
        backgroundPermission,
      }));

      if (backgroundPermission !== 'granted' || !state.activeSession || !acceptsExplicitCapture(state.activeSession.sessionId) || !isCurrentAccount()) {
        await refreshRuntimeState();
        return;
      }

      captureGuardRef.current.closeCapture();
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
      await writeQueueRef.current;
      await clearBackgroundTaskFailure();
      await startBackgroundLocation();
      await refreshRuntimeState();
    } catch {
      suspendTelemetryAuthority();
      await stopBackgroundLocation().catch(() => undefined);
      setState((currentState) => ({
        ...currentState,
        phase: currentState.activeSession ? 'ready_to_resume' : 'idle',
        captureMode: null,
        errorCode: 'capture_failed',
      }));
    } finally {
      captureGuardRef.current.endOperation();
    }
  }, [refreshRuntimeState, requestPermission, state.activeSession, state.phase, isCurrentAccount]);

  const start = useCallback(async () => {
    if (state.phase === 'busy' || state.phase === 'recording') return;
    if (!captureGuardRef.current.tryBeginOperation()) return;
    setState((current) => ({ ...current, phase: 'busy', errorCode: null }));

    let createdSession: TripSessionSummary | null = null;
    const generation = telemetryAuthorityGeneration();
    const assertStart = () => { if (!isCurrentAccount() || generation !== telemetryAuthorityGeneration()) throw new Error('CAPTURE_CANCELLED'); };
    try {
      if (!isCurrentAccount()) throw new Error('TELEMETRY_ACCOUNT_CHANGED');
      await flushRevocation();
      assertStart();
      if (telemetry) {
        if (!telemetry.manageConsent) throw new Error('CONSENT_API_REQUIRED');
        await telemetry.manageConsent('grant', PRECISE_LOCATION_POLICY_VERSION, Crypto.randomUUID());
        assertStart();
        await markLocalConsentGranted();
        assertStart();
      }
      if (!(await requestPermission())) {
        setState((current) => ({ ...current, phase: 'idle' }));
        return;
      }
      assertStart();

      if (telemetry) {
        const scope = telemetry.getScope();
        if (!scope) {
          setState((current) => ({
            ...current,
            phase: 'idle',
            errorCode: 'precise_location_consent_required',
          }));
          return;
        }
        const identity = await prepareTripSessionIdentity();
        await telemetry.registerInstallation(identity.installationId);
        const backgroundAvailable = await isBackgroundLocationAvailable();
        const backgroundPermission = backgroundAvailable
          ? toPermissionState(await Location.getBackgroundPermissionsAsync())
          : 'checking';
        const captureMode =
          backgroundAvailable && backgroundPermission === 'granted'
            ? 'background'
            : 'foreground';
        const remote = await telemetry.startTrip({ ...identity, captureMode });
        try {
          assertStart();
          createdSession = await startTripSession({
            ...identity,
            tenantId: remote.tenantId,
            deviceId: remote.deviceId,
            tripId: remote.tripId,
            consentRevisionId: remote.consentRevisionId,
          });
        } catch (error) {
          await telemetry.endTrip({
            tripId: remote.tripId,
            clientSessionId: identity.clientSessionId,
          }).catch(() => undefined);
          throw error;
        }
      } else {
        createdSession = await startTripSession();
      }
      setState((current) => ({ ...current, activeSession: createdSession }));
      assertStart();
      await beginCapture(createdSession);
      await refreshPendingCount();
    } catch (error) {
      suspendTelemetryAuthority();
      await stopBackgroundLocation().catch(() => undefined);
      let stoppedFailedSession = false;
      if (createdSession && error instanceof Error && error.message !== 'LOCATION_SERVICES_DISABLED') {
        await stopTripSession(createdSession.sessionId, 'watch_start_failed')
          .then(async (stopped) => {
            stoppedFailedSession = true;
            if (telemetry && stopped.serverTripId) {
              await telemetry.endTrip({
                tripId: stopped.serverTripId,
                clientSessionId: stopped.sessionId,
              }).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      }
      setState((current) => ({
        ...current,
        activeSession: stoppedFailedSession ? null : current.activeSession,
        phase: stoppedFailedSession ? 'error' : current.activeSession ? 'ready_to_resume' : 'error',
        captureMode: null,
        errorCode:
          current.errorCode === 'location_services_disabled'
            ? 'location_services_disabled'
            : 'capture_failed',
      }));
    } finally {
      captureGuardRef.current.endOperation();
    }
  }, [beginCapture, flushRevocation, isCurrentAccount, refreshPendingCount, requestPermission, state.phase, telemetry]);

  const resume = useCallback(async () => {
    if (!state.activeSession || state.phase === 'busy' || state.phase === 'recording') {
      return;
    }
    if (!captureGuardRef.current.tryBeginOperation()) return;
    setState((current) => ({ ...current, phase: 'busy', errorCode: null }));
    const generation = telemetryAuthorityGeneration();

    try {
      const scope = telemetry?.refreshScope ? await telemetry.refreshScope() : telemetry?.getScope();
      if (!isCurrentAccount() || await consentOutboxStorage.read() || await isLocalConsentRevoked() || telemetry && (!scope || scope.consentRevisionId !== state.activeSession.consentRevisionId)) throw new Error('PRECISE_LOCATION_CONSENT_REQUIRED');
      if (!(await requestPermission())) {
        setState((current) => ({ ...current, phase: 'ready_to_resume' }));
        return;
      }
      if (!isCurrentAccount() || generation !== telemetryAuthorityGeneration()) throw new Error('CAPTURE_CANCELLED');
      await beginCapture(state.activeSession);
    } catch {
      suspendTelemetryAuthority();
      await stopBackgroundLocation().catch(() => undefined);
      setState((current) => ({
        ...current,
        phase: 'ready_to_resume',
        captureMode: null,
        errorCode:
          current.errorCode === 'location_services_disabled'
            ? 'location_services_disabled'
            : 'capture_failed',
      }));
    } finally {
      captureGuardRef.current.endOperation();
    }
  }, [beginCapture, isCurrentAccount, requestPermission, state.activeSession, state.phase, telemetry]);

  const stop = useCallback(async () => {
    if (!state.activeSession || state.phase === 'busy') return;
    if (!captureGuardRef.current.tryBeginOperation()) return;
    setState((current) => ({ ...current, phase: 'busy', errorCode: null }));
    captureGuardRef.current.closeCapture();
    suspendTelemetryAuthority();
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;

    try {
      await stopBackgroundLocation();
      await writeQueueRef.current;
      const stopped = await stopTripSession(state.activeSession.sessionId, 'user_stopped');
      if (telemetry && stopped.serverTripId) {
        const uid = telemetry.getOwnerUid?.();
        if (uid && isCurrentAccount()) await queueTripEnd(uid, stopped.serverTripId, stopped.sessionId);
        void flushTripEnds(telemetry).catch(() => undefined);
      }
      void requestTelemetryUpload().then(refreshPendingCount).catch(() => undefined);
      const pendingUploadCount = await getPendingUploadCount();
      setState((current) => ({
        ...current,
        phase: 'idle',
        captureMode: null,
        activeSession: null,
        lastCompletedSession: stopped,
        pendingUploadCount,
        errorCode: null,
      }));
    } catch {
      setState((current) => ({
        ...current,
        phase: 'error',
        captureMode: null,
        errorCode: 'capture_failed',
      }));
    } finally {
      captureGuardRef.current.endOperation();
    }
  }, [isCurrentAccount, refreshPendingCount, state.activeSession, state.phase, telemetry]);

  const suspendCapture = useCallback(async () => {
    // No upload/end request here: suspension must work even without networking.
    captureGuardRef.current.closeCapture();
    suspendTelemetryAuthority();
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    setState((current) => ({ ...current, activeSession: null, captureMode: null, phase: 'idle' }));
    await stopBackgroundLocation();
    await writeQueueRef.current;
    const active = await getActiveTripSession();
    if (active) {
      await stopTripSession(active.sessionId, 'user_stopped');
      const uid = telemetry?.getOwnerUid?.();
      if (uid && active.serverTripId && isCurrentAccount()) await queueTripEnd(uid, active.serverTripId, active.sessionId);
    }
    setState((current) => ({ ...current, activeSession: null, captureMode: null, phase: 'idle' }));
  }, [telemetry, isCurrentAccount]);

  const revokeConsent = useCallback(async () => {
    // Local OFF precedes persistence or any network work, including offline failure.
    try {
      await suspendCapture().catch(() => undefined);
      const uid = telemetry?.getOwnerUid?.();
      if (!uid || !isCurrentAccount()) throw new Error('CONSENT_ACCOUNT_MISMATCH');
      await queueConsentRevocation(consentOutboxStorage, uid, Crypto.randomUUID);
      await flushRevocation();
    } catch {
      setState((current) => ({ ...current, errorCode: 'precise_location_consent_required' }));
    }
  }, [suspendCapture, telemetry, isCurrentAccount, flushRevocation]);

  return { state, start, resume, stop, suspendCapture, revokeConsent, enableBackground, refresh: refreshRuntimeState };
}
