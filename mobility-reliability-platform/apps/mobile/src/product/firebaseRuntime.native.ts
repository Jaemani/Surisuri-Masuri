import { getApp } from '@react-native-firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
  type AppCheck,
} from '@react-native-firebase/app-check';
import {
  getAuth,
  onAuthStateChanged,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
  type ConfirmationResult,
} from '@react-native-firebase/auth';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { FirebaseProductRepository } from './repository';
import { createAccountDeletionApi, type AccountDeletionStatus } from './accountDeletion';
import { normalizePhoneNumber } from './phoneNumber';
import type { ProductRuntime, FirebaseRuntimePhase, FirebaseInitializationStage } from './firebaseRuntime.types';
import { RuntimeDeadlineError, withRuntimeDeadline } from './runtimeDeadline';
import { tenantForFirebaseUid } from './tenantRouting';
import { setTelemetryAccountAuthority } from '../telemetry/privacyRuntime';

const tenantId = process.env.EXPO_PUBLIC_FIREBASE_TENANT_ID ?? '01a03b5d-d400-76ea-a478-7c676b7ca817';
const functionsBaseUrl = process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_BASE_URL ?? 'https://us-central1-soo-ri.cloudfunctions.net';
// Never select the debug attestation provider in a release binary.
const appCheckDebugToken = __DEV__ ? process.env.EXPO_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN : undefined;

let appCheckInstance: AppCheck | undefined;
// RNFB replaces UserClass on token refresh/confirm without an Auth-state event.
// A UID identifies the actor; observed Auth events fence distinct login sessions.
let authSessionGeneration = 0;
function advanceAuthSession() { authSessionGeneration++; requestTokenFlight = undefined; }
function sameAuthSession(uid: string | undefined, generation: number) {
  return authSessionGeneration === generation && getAuth(getApp()).currentUser?.uid === uid;
}
let requestTokenFlight:
  | {
      forceRefresh: boolean;
      uid: string;
      generation: number;
      promise: Promise<{ idToken: string | null; appCheckToken: string | null }>;
    }
  | undefined;

function appCheck(): AppCheck {
  if (appCheckInstance) return appCheckInstance;
  const provider = new ReactNativeFirebaseAppCheckProvider();
  provider.configure({
    android: appCheckDebugToken
      ? { provider: 'debug', debugToken: appCheckDebugToken }
      : { provider: 'playIntegrity' },
    apple: appCheckDebugToken
      ? { provider: 'debug', debugToken: appCheckDebugToken }
      : { provider: 'appAttestWithDeviceCheckFallback' },
  });
  appCheckInstance = initializeAppCheck(getApp(), {
    provider,
    isTokenAutoRefreshEnabled: true,
  });
  return appCheckInstance;
}

export async function getFirebaseRequestTokens(forceRefresh = false): Promise<{
  idToken: string | null;
  appCheckToken: string | null;
}> {
  const auth = getAuth(getApp());
  const user = auth.currentUser;
  const generation = authSessionGeneration;
  if (!user) return { idToken: null, appCheckToken: null };
  if (requestTokenFlight?.forceRefresh === forceRefresh && requestTokenFlight.uid === user.uid && requestTokenFlight.generation === generation) {
    return requestTokenFlight.promise;
  }
  const pending = withRuntimeDeadline(Promise.all([
    user.getIdToken(forceRefresh),
    getToken(appCheck(), forceRefresh),
  ]).then(([idToken, appCheckResult]) => sameAuthSession(user.uid, generation)
    ? { idToken, appCheckToken: appCheckResult?.token ?? null }
    : { idToken: null, appCheckToken: null }), 15_000);
  requestTokenFlight = { forceRefresh, uid: user.uid, generation, promise: pending };
  try {
    return await pending;
  } finally {
    if (requestTokenFlight?.promise === pending) requestTokenFlight = undefined;
  }
}

function repositoryForCurrentUser(): FirebaseProductRepository {
  const auth = getAuth(getApp());
  const user = auth.currentUser;
  const generation = authSessionGeneration;
  return new FirebaseProductRepository({
    baseUrl: functionsBaseUrl,
    tenantId: tenantForFirebaseUid(user?.uid, tenantId),
    ownerUid: user?.uid,
    auth: {
      async getIdToken(forceRefresh) {
        if (!user || !sameAuthSession(user.uid, generation)) return null;
        const token = await withRuntimeDeadline(auth.currentUser!.getIdToken(forceRefresh), 15_000);
        return sameAuthSession(user.uid, generation) ? token : null;
      },
    },
    appCheck: {
      async getToken(forceRefresh) {
        if (!user || !sameAuthSession(user.uid, generation)) return null;
        const token = await withRuntimeDeadline(getToken(appCheck(), forceRefresh), 15_000);
        return sameAuthSession(user.uid, generation) ? token : null;
      },
    },
    createIdempotencyKey: randomUUID,
  });
}

function readableAuthError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code.includes('invalid-phone-number')) return '휴대폰 번호를 확인해 주세요.';
  if (code.includes('invalid-verification-code')) return '인증번호가 일치하지 않습니다.';
  if (code.includes('too-many-requests')) return '요청이 많습니다. 잠시 후 다시 시도해 주세요.';
  if (code.includes('network-request-failed')) return '네트워크 연결을 확인해 주세요.';
  if (error instanceof Error && error.message.startsWith('휴대폰 번호를 ')) return error.message;
  if (error instanceof Error && error.message === PHONE_AUTH_CONSENT_REQUIRED) return error.message;
  if (code.includes('session-expired')) return '인증 시간이 만료되었습니다. 인증번호를 다시 요청해 주세요.';
  return '인증을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

const PHONE_AUTH_CONSENT_REQUIRED = '전화번호 인증 안내를 읽고 동의해 주세요.';

// This check also protects the SDK boundary if a caller bypasses the screen.
// Consent is explicit for this request; it is never inferred from a previous login.
export function requestPhoneVerification(auth: ReturnType<typeof getAuth>, phoneNumber: string, phoneAuthConsent: boolean) {
  if (phoneAuthConsent !== true) throw new Error(PHONE_AUTH_CONSENT_REQUIRED);
  return signInWithPhoneNumber(auth, normalizePhoneNumber(phoneNumber));
}

export function useProductRuntime(): ProductRuntime {
  const auth = useMemo(() => {
    // Firebase requires App Check to be configured before Auth or other SDKs
    // can issue network requests for this app process.
    appCheck();
    return getAuth(getApp());
  }, []);
  const confirmation = useRef<ConfirmationResult | null>(null);
  const phoneOperation = useRef(0);
  const disposedRuntime = useRef(false);
  const observedAuthUid = useRef<string | undefined>(undefined);
  const [phase, setPhase] = useState<FirebaseRuntimePhase>('checking');
  const [repository, setRepository] = useState<FirebaseProductRepository | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accountDeletionStatus, setAccountDeletionStatus] = useState<AccountDeletionStatus | null>(null);
  const [initializationStage, setInitializationStage] = useState<FirebaseInitializationStage | null>('auth_event');
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const observedAuth = useRef(false);
  const accountDeletion = useMemo(() => createAccountDeletionApi(functionsBaseUrl, () => getFirebaseRequestTokens(true)), []);

  useEffect(() => {
    disposedRuntime.current = false;
    let disposed = false, eventGeneration = 0, failed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stage: FirebaseInitializationStage = 'auth_event';
    const labels: Record<FirebaseInitializationStage, string> = {
      auth_event: '로그인 상태', capture_stop: '위치 기록 중지', local_account: '기기 내 계정',
      identity_tokens: '보안 인증', account_status: '계정 상태', withdrawal_cleanup: '탈퇴 기록 정리',
    };
    const fail = (event: number, timedOut: boolean) => {
      if (disposed || event !== eventGeneration) return;
      failed = true; eventGeneration++; clearTimeout(timer); advanceAuthSession();
      setTelemetryAccountAuthority(null); setRepository(null);
      setError(`${labels[stage]} 확인${timedOut ? '이 지연되고 있어요' : '을 완료하지 못했어요'}. 다시 시도해 주세요.`);
      setPhase('error');
    };
    const watch = (event: number) => { clearTimeout(timer); timer = setTimeout(() => fail(event, true), 30_000); };
    const initialize = async (user: typeof auth.currentUser) => {
      if (disposed || failed || auth.currentUser?.uid !== user?.uid) return;
      const event = ++eventGeneration, session = authSessionGeneration, uid = user?.uid;
      const current = () => !disposed && !failed && event === eventGeneration && sameAuthSession(uid, session);
      const move = (next: FirebaseInitializationStage) => { if (current()) { stage = next; setInitializationStage(next); } };
      setTelemetryAccountAuthority(null); confirmation.current = null;
      setError(null); setRepository(null); setAccountDeletionStatus(null); setPhase('checking');
      move('capture_stop'); watch(event);
      try {
        const capture = await import('../telemetry/backgroundLocationRuntime');
        if (!current()) return;
        await capture.stopBackgroundLocation();
        if (!current()) return;
        move('local_account');
        const database = await import('../telemetry/database');
        if (!current()) return;
        await database.selectTelemetryAccount(uid ?? null);
        if (!current()) return;
        if (!user) { clearTimeout(timer); setInitializationStage(null); setPhase('signed_out'); return; }
        const status = await createAccountDeletionApi(functionsBaseUrl, async () => {
          move('identity_tokens');
          const tokens = await getFirebaseRequestTokens(true);
          move('account_status');
          return current() ? tokens : { idToken: null, appCheckToken: null };
        }).status();
        if (!current()) return;
        setAccountDeletionStatus(status);
        if (status && status.state !== 'cancelled') {
          move('withdrawal_cleanup');
          await capture.stopBackgroundLocation();
          if (!current()) return;
          await database.eraseLocalTelemetryForWithdrawal();
          if (!current()) return;
        }
        clearTimeout(timer);
        if (!status || status.state === 'cancelled') setTelemetryAccountAuthority(uid!);
        setRepository(repositoryForCurrentUser()); setInitializationStage(null); setPhase('ready');
      } catch { if (current()) fail(event, false); }
    };
    advanceAuthSession(); setTelemetryAccountAuthority(null);
    setRepository(null); setError(null); setPhase('checking'); setInitializationStage('auth_event'); watch(eventGeneration);
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChanged(auth, (user) => {
        if (disposed || failed || auth.currentUser?.uid !== user?.uid) return;
        phoneOperation.current++; observedAuthUid.current = user?.uid;
        advanceAuthSession(); setTelemetryAccountAuthority(null); observedAuth.current = true; void initialize(user);
      });
      if (initializationAttempt > 0 && observedAuth.current) void initialize(auth.currentUser);
    } catch { fail(eventGeneration, false); }
    return () => { disposed = true; disposedRuntime.current = true; phoneOperation.current++; eventGeneration++; clearTimeout(timer); unsubscribe?.(); advanceAuthSession(); setTelemetryAccountAuthority(null); };
  }, [auth, initializationAttempt]);

  const retryInitialization = useCallback(() => { phoneOperation.current++; advanceAuthSession(); setTelemetryAccountAuthority(null); setInitializationAttempt((value) => value + 1); }, []);

  const sendVerificationCode = useCallback(async (phoneNumber: string, phoneAuthConsent: boolean) => {
    const operation = ++phoneOperation.current;
    advanceAuthSession(); const session = authSessionGeneration, uid = auth.currentUser?.uid;
    const current = () => !disposedRuntime.current && operation === phoneOperation.current && session === authSessionGeneration;
    setTelemetryAccountAuthority(null); setRepository(null); confirmation.current = null;
    setError(null); setPhase('checking');
    try {
      const result = await withRuntimeDeadline(requestPhoneVerification(auth, phoneNumber, phoneAuthConsent), 30_000);
      if (!current()) return;
      if (auth.currentUser?.uid !== uid) { setError('로그인 상태가 변경됐어요. 다시 확인해 주세요.'); setPhase('error'); return; }
      confirmation.current = result;
      setPhase('verification_sent');
    } catch (authError) {
      if (!current()) return;
      phoneOperation.current++;
      setError(authError instanceof RuntimeDeadlineError ? '문자 인증 요청이 지연되고 있어요. 다시 시도해 주세요.' : readableAuthError(authError));
      setPhase(auth.currentUser ? 'error' : 'signed_out');
    }
  }, [auth]);

  const confirmVerificationCode = useCallback(async (code: string) => {
    const pendingConfirmation = confirmation.current;
    if (!pendingConfirmation) {
      setError('인증번호를 다시 요청해 주세요.');
      setPhase('signed_out');
      return;
    }
    const operation = ++phoneOperation.current;
    advanceAuthSession(); const session = authSessionGeneration, uid = auth.currentUser?.uid;
    const current = () => !disposedRuntime.current && operation === phoneOperation.current && session === authSessionGeneration;
    const unexpectedAccount = () => {
      if (disposedRuntime.current || auth.currentUser?.uid === observedAuthUid.current) return;
      // RNFB confirm may replace its global User without an Auth event even after
      // our caller timed out/cancelled. Never keep another actor's ready UI then.
      phoneOperation.current++; advanceAuthSession(); setTelemetryAccountAuthority(null); setRepository(null);
      setError('로그인 상태가 변경됐어요. 다시 확인해 주세요.'); setPhase('error');
    };
    setTelemetryAccountAuthority(null); setRepository(null); setError(null); setPhase('checking');
    try {
      const result = await withRuntimeDeadline(pendingConfirmation.confirm(code.trim()), 30_000);
      if (!current()) { unexpectedAccount(); return; }
      const actualUser = auth.currentUser;
      if (!actualUser) { setError('인증 결과를 확인하지 못했어요. 다시 시도해 주세요.'); setPhase('verification_sent'); return; }
      if (result?.user?.uid && result.user.uid !== actualUser.uid) {
        phoneOperation.current++; advanceAuthSession(); setTelemetryAccountAuthority(null); setRepository(null);
        setError('로그인 상태가 변경됐어요. 다시 확인해 주세요.'); setPhase('error'); return;
      }
      // Successful official SDK confirmation is evidence, not a fabricated Auth
      // event. Recheck its real currentUser through every normal init gate.
      observedAuth.current = true; observedAuthUid.current = actualUser.uid;
      setInitializationAttempt((value) => value + 1);
    } catch (authError) {
      if (!current()) { unexpectedAccount(); return; }
      phoneOperation.current++;
      setError(authError instanceof RuntimeDeadlineError ? '인증번호 확인이 지연되고 있어요. 다시 시도해 주세요.' : readableAuthError(authError));
      setPhase(auth.currentUser?.uid === uid ? 'verification_sent' : 'error');
    }
  }, []);

  const resetVerification = useCallback(() => {
    phoneOperation.current++;
    confirmation.current = null;
    setError(null);
    setPhase('signed_out');
  }, []);

  const signOut = useCallback(async () => {
    phoneOperation.current++;
    advanceAuthSession();
    const generation = authSessionGeneration, uid = auth.currentUser?.uid;
    setTelemetryAccountAuthority(null);
    setRepository(null); setPhase('checking');
    // Native stop has no cancellation API. Do not retain credentials indefinitely
    // if it stalls: process authority is already revoked and SDK logout still runs.
    try { await withRuntimeDeadline(import('../telemetry/backgroundLocationRuntime').then((capture) => capture.stopBackgroundLocation()), 10_000); }
    catch { /* No claim that the native OS task stopped; future init retries it. */ }
    if (!sameAuthSession(uid, generation)) return;
    try {
      await withRuntimeDeadline(firebaseSignOut(auth), 15_000);
      if (auth.currentUser && !sameAuthSession(uid, generation)) return;
      if (auth.currentUser) { setError('로그아웃을 완료하지 못했어요. 다시 시도해 주세요.'); setPhase('error'); return; }
      setInitializationAttempt((value) => value + 1);
    } catch {
      if (!sameAuthSession(uid, generation)) return;
      setError('로그아웃을 완료하지 못했어요. 다시 시도해 주세요.'); setPhase('error');
    }
  }, [auth]);

  return { phase, repository, error, isProduction: true, accountDeletion, accountDeletionStatus, authenticated: Boolean(auth.currentUser), initializationStage, retryInitialization, sendVerificationCode, confirmVerificationCode, resetVerification, signOut };
}

export async function getFirebaseTelemetryRequestTokens(forceRefresh = false, expectedUid?: string) {
  const auth = getAuth(getApp());
  const user = auth.currentUser;
  const generation = authSessionGeneration;
  if (!user || expectedUid && user.uid !== expectedUid) return { idToken: null, appCheckToken: null };
  const status = await createAccountDeletionApi(functionsBaseUrl, () => getFirebaseRequestTokens(forceRefresh)).status();
  if (status && status.state !== 'cancelled') return { idToken: null, appCheckToken: null };
  if (!sameAuthSession(user.uid, generation)) return { idToken: null, appCheckToken: null };
  const tokens = await getFirebaseRequestTokens(forceRefresh);
  return sameAuthSession(user.uid, generation) ? tokens : { idToken: null, appCheckToken: null };
}
