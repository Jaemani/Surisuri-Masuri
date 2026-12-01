import { createUploadDispositionCommand } from './uploadDisposition';
import type { UploadDispositionCommand } from './uploadDisposition';
import type { UploadLeasePersistenceResult } from './uploadLeaseCoordinator';
import { createUploadRetryAt } from './uploadRetryPolicy';
import {
  classifyUploadResponse,
  type UploadDisposition,
} from './syncProtocol';
import type { UploadBatchMaterializationResult } from './uploadMaterializer';

export type TelemetryUploadResponse = {
  status: number;
  payload: unknown;
};

export type TelemetryUploaderDependencies = {
  materialize(): Promise<UploadBatchMaterializationResult>;
  lease(): Promise<UploadLeasePersistenceResult>;
  applyDisposition(command: UploadDispositionCommand): Promise<unknown>;
  getIdToken(forceRefresh: boolean): Promise<string | null>;
  getAppCheckToken(forceRefresh: boolean): Promise<string | null>;
  send(input: {
    body: string;
    idToken: string;
    appCheckToken: string;
    signal: AbortSignal;
  }): Promise<TelemetryUploadResponse>;
  now(): string;
  randomUnit(): number;
  timeoutMilliseconds?: number;
};

export type TelemetryUploadRunResult =
  | { kind: 'no_work' }
  | { kind: 'local_hold'; clientBatchId: string; reason: string }
  | {
      kind: 'persisted';
      clientBatchId: string;
      disposition: Exclude<UploadDisposition, { kind: 'reauthenticate' }>;
    };

const DEFAULT_TIMEOUT_MILLISECONDS = 15_000;

async function credentials(
  dependencies: TelemetryUploaderDependencies,
  forceRefresh: boolean,
): Promise<{ idToken: string; appCheckToken: string } | null> {
  const [idToken, appCheckToken] = await Promise.all([
    dependencies.getIdToken(forceRefresh),
    dependencies.getAppCheckToken(forceRefresh),
  ]);
  if (!idToken || !appCheckToken) return null;
  return { idToken, appCheckToken };
}

async function sendWithTimeout(
  dependencies: TelemetryUploaderDependencies,
  body: string,
  auth: { idToken: string; appCheckToken: string },
): Promise<TelemetryUploadResponse> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error('TELEMETRY_UPLOAD_TIMEOUT'));
    }, dependencies.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS);
  });
  try {
    return await Promise.race([dependencies.send({ body, ...auth, signal: controller.signal }), deadline]);
  } finally {
    clearTimeout(timeout);
  }
}

async function transportDisposition(
  dependencies: TelemetryUploaderDependencies,
  lease: Extract<UploadLeasePersistenceResult['result'], { kind: 'leased' }>['lease'],
): Promise<Exclude<UploadDisposition, { kind: 'reauthenticate' }>> {
  try {
    const initialCredentials = await credentials(dependencies, false);
    if (!initialCredentials) return { kind: 'retry', code: 'network_failure' };
    const response = await sendWithTimeout(dependencies, lease.body, initialCredentials);
    const disposition = classifyUploadResponse(response.status, response.payload, {
      clientBatchId: lease.clientBatchId,
      sampleCount: lease.sampleCount,
    });

    if (disposition.kind === 'reauthenticate') {
      const refreshedCredentials = await credentials(dependencies, true);
      if (!refreshedCredentials) return { kind: 'retry', code: 'network_failure' };
      const refreshedResponse = await sendWithTimeout(
        dependencies,
        lease.body,
        refreshedCredentials,
      );
      const refreshedDisposition = classifyUploadResponse(
        refreshedResponse.status,
        refreshedResponse.payload,
        {
        clientBatchId: lease.clientBatchId,
        sampleCount: lease.sampleCount,
        },
      );
      if (refreshedDisposition.kind === 'reauthenticate') {
        return { kind: 'hold', code: 'authorization_rejected' };
      }
      return refreshedDisposition;
    }
    return disposition;
  } catch {
    return { kind: 'retry', code: 'network_failure' };
  }
}

export async function uploadNextTelemetryBatch(
  dependencies: TelemetryUploaderDependencies,
): Promise<TelemetryUploadRunResult> {
  await dependencies.materialize();
  const leased = await dependencies.lease();
  if (leased.result.kind === 'none') return { kind: 'no_work' };
  if (leased.result.kind === 'held') {
    return {
      kind: 'local_hold',
      clientBatchId: leased.result.clientBatchId,
      reason: leased.result.reason,
    };
  }

  const lease = leased.result.lease;
  const disposition = await transportDisposition(dependencies, lease);
  const observedAt = dependencies.now();
  const retryAt =
    disposition.kind === 'retry'
      ? createUploadRetryAt({
          code: disposition.code,
          attemptCount: lease.attemptCount,
          observedAt,
          randomUnit: dependencies.randomUnit(),
        })
      : undefined;
  await dependencies.applyDisposition(
    createUploadDispositionCommand({ lease, disposition, observedAt, retryAt }),
  );
  return { kind: 'persisted', clientBatchId: lease.clientBatchId, disposition };
}

export function createSingleFlightTelemetryUploader(
  dependencies: TelemetryUploaderDependencies,
): () => Promise<TelemetryUploadRunResult> {
  let active: Promise<TelemetryUploadRunResult> | null = null;
  return () => {
    if (active) return active;
    const run = uploadNextTelemetryBatch(dependencies);
    const flight = run.finally(() => {
      if (active === flight) active = null;
    });
    active = flight;
    return active;
  };
}
