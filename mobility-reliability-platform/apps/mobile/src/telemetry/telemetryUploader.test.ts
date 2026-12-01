import { describe, expect, it, vi } from 'vitest';

import type { UploadLeaseReference } from './uploadLease';
import {
  createSingleFlightTelemetryUploader,
  uploadNextTelemetryBatch,
  type TelemetryUploaderDependencies,
} from './telemetryUploader';

const lease: UploadLeaseReference = {
  clientBatchId: '80000000-0000-4000-8000-000000000001',
  sessionId: '80000000-0000-4000-8000-000000000002',
  sampleCount: 1,
  attemptCount: 1,
  leaseOwnerId: '80000000-0000-4000-8000-000000000003',
  leaseExpiresAt: '2026-09-05T01:02:00.000Z',
  body: '{"schemaVersion":"telemetry-batch.v2"}',
  bodySha256: 'a'.repeat(64),
};

const acknowledgment = {
  receiptId: '80000000-0000-4000-8000-000000000004',
  batchId: '80000000-0000-4000-8000-000000000005',
  clientBatchId: lease.clientBatchId,
  state: 'stored' as const,
  sampleCount: 1,
  replay: false,
};

function harness(
  overrides: Partial<TelemetryUploaderDependencies> = {},
): TelemetryUploaderDependencies {
  return {
    materialize: vi.fn(async () => ({ kind: 'none' as const })),
    lease: vi.fn(async () => ({
      kind: 'committed' as const,
      result: { kind: 'leased' as const, lease },
    })),
    applyDisposition: vi.fn(async () => undefined),
    getIdToken: vi.fn(async () => 'id-token'),
    getAppCheckToken: vi.fn(async () => 'app-check-token'),
    send: vi.fn(async () => ({ status: 202, payload: acknowledgment })),
    now: () => '2026-09-05T01:00:00.000Z',
    randomUnit: () => 0,
    timeoutMilliseconds: 100,
    ...overrides,
  };
}

describe('telemetry uploader', () => {
  it('materializes, leases, authenticates, sends and persists an acknowledgment', async () => {
    const dependencies = harness();
    await expect(uploadNextTelemetryBatch(dependencies)).resolves.toEqual({
      kind: 'persisted',
      clientBatchId: lease.clientBatchId,
      disposition: { kind: 'acknowledged', acknowledgment },
    });
    expect(dependencies.send).toHaveBeenCalledWith({
      body: lease.body,
      idToken: 'id-token',
      appCheckToken: 'app-check-token',
      signal: expect.any(AbortSignal),
    });
    expect(dependencies.applyDisposition).toHaveBeenCalledWith(
      expect.objectContaining({ disposition: { kind: 'acknowledged', acknowledgment } }),
    );
  });

  it('refreshes both credentials once after a 401', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ status: 401, payload: {} })
      .mockResolvedValueOnce({ status: 202, payload: acknowledgment });
    const dependencies = harness({ send });
    await uploadNextTelemetryBatch(dependencies);
    expect(dependencies.getIdToken).toHaveBeenNthCalledWith(1, false);
    expect(dependencies.getIdToken).toHaveBeenNthCalledWith(2, true);
    expect(dependencies.getAppCheckToken).toHaveBeenNthCalledWith(2, true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('holds a batch when refreshed credentials are still rejected', async () => {
    const dependencies = harness({
      send: vi.fn(async () => ({ status: 401, payload: {} })),
    });
    const result = await uploadNextTelemetryBatch(dependencies);
    expect(result).toEqual({
      kind: 'persisted',
      clientBatchId: lease.clientBatchId,
      disposition: { kind: 'hold', code: 'authorization_rejected' },
    });
  });

  it('persists bounded retry metadata for a network failure', async () => {
    const dependencies = harness({ send: vi.fn(async () => Promise.reject(new Error('offline'))) });
    await uploadNextTelemetryBatch(dependencies);
    expect(dependencies.applyDisposition).toHaveBeenCalledWith(
      expect.objectContaining({
        disposition: { kind: 'retry', code: 'network_failure' },
        retryAt: '2026-09-05T01:00:02.500Z',
      }),
    );
  });

  it('coalesces concurrent runs into one flight', async () => {
    let resolveSend: ((value: { status: number; payload: unknown }) => void) | undefined;
    const response = new Promise<{ status: number; payload: unknown }>((resolve) => {
      resolveSend = resolve;
    });
    const dependencies = harness({
      send: vi.fn(() => response),
    });
    const upload = createSingleFlightTelemetryUploader(dependencies);
    const first = upload();
    const second = upload();
    expect(first).toBe(second);
    resolveSend?.({ status: 202, payload: acknowledgment });
    await first;
    expect(dependencies.materialize).toHaveBeenCalledTimes(1);
    await upload();
    expect(dependencies.materialize).toHaveBeenCalledTimes(2);
  });

  it('releases a timed-out flight even when the transport ignores abort', async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      const dependencies = harness({ send: vi.fn((input) => {
        signal = input.signal;
        return new Promise<never>(() => undefined);
      }) });
      const upload = createSingleFlightTelemetryUploader(dependencies);
      const first = upload();
      await vi.advanceTimersByTimeAsync(101);
      await expect(first).resolves.toMatchObject({ disposition: { kind: 'retry', code: 'network_failure' } });
      expect(signal?.aborted).toBe(true);
      const second = upload();
      expect(second).not.toBe(first);
      await vi.advanceTimersByTimeAsync(101);
      await second;
      expect(dependencies.applyDisposition).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
