import { applyUploadDisposition, leaseNextUploadBatch, materializeNextUploadBatch } from './database';
import { getFirebaseTelemetryRequestTokens } from '../product/firebaseRuntime.native';
import { uploadNextTelemetryBatch, type TelemetryUploadRunResult } from './telemetryUploader';
import { currentTelemetryAccount, telemetryAuthorityGeneration, registerTelemetryRequest } from './privacyRuntime';
import { consentOutboxStorage, isLocalConsentRevoked } from './consentStorage';

const gatewayBaseUrl = process.env.EXPO_PUBLIC_TELEMETRY_GATEWAY_BASE_URL?.replace(/\/$/, '');
let flight: { generation: number; promise: Promise<TelemetryUploadRunResult> } | null = null;
export async function requestTelemetryUpload(): Promise<TelemetryUploadRunResult> {
  const uid = currentTelemetryAccount();
  if (!gatewayBaseUrl || !uid || await consentOutboxStorage.read() || await isLocalConsentRevoked()) return { kind: 'no_work' };
  const generation = telemetryAuthorityGeneration();
  const assertAccount = () => {
    if (uid !== currentTelemetryAccount() || generation !== telemetryAuthorityGeneration()) throw new Error('TELEMETRY_ACCOUNT_CHANGED');
  };
  if (flight?.generation === generation) return flight.promise;
  const promise = uploadNextTelemetryBatch({
    materialize: async () => { assertAccount(); return materializeNextUploadBatch(); },
    lease: async () => { assertAccount(); return leaseNextUploadBatch(); },
    applyDisposition: async (command) => { assertAccount(); return applyUploadDisposition(command); },
    getIdToken: async (force) => { assertAccount(); const tokens = await getFirebaseTelemetryRequestTokens(force, uid); assertAccount(); return tokens.idToken; },
    getAppCheckToken: async (force) => { assertAccount(); const tokens = await getFirebaseTelemetryRequestTokens(force, uid); assertAccount(); return tokens.appCheckToken; },
    async send({ body, idToken, appCheckToken, signal }) {
      assertAccount();
      if (await consentOutboxStorage.read() || await isLocalConsentRevoked()) throw new Error('CONSENT_REVOCATION_PENDING');
      assertAccount();
      const controller = new AbortController();
      const unregister = registerTelemetryRequest(controller);
      const cancel = () => controller.abort();
      signal.addEventListener('abort', cancel);
      if (signal.aborted) cancel();
      try {
        const response = await fetch(`${gatewayBaseUrl}/v1/telemetry/batches`, { method: 'POST', headers: {
          Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json', 'X-Firebase-AppCheck': appCheckToken,
        }, body, signal: controller.signal });
        assertAccount();
        let payload: unknown = null;
        try { payload = await response.json(); } catch { /* Classification handles a malformed response. */ }
        return { status: response.status, payload };
      } finally { signal.removeEventListener('abort', cancel); unregister(); }
    },
    now: () => new Date().toISOString(), randomUnit: Math.random,
  });
  flight = { generation, promise };
  try { return await promise; } finally { if (flight?.promise === promise) flight = null; }
}
