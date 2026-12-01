import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

import { migrateTelemetryDatabaseCore } from './databaseMigration';
import type { NormalizedLocationSample, SampleRejectionReason } from './samplePolicy';
import {
  materializeNextUploadBatchCore,
  type UploadBatchMaterializationResult,
} from './uploadMaterializer';
import {
  leaseNextUploadBatchWithRecovery,
  type ManagedUploadLeaseConnection,
  type UploadLeasePersistenceResult,
} from './uploadLeaseCoordinator';
import type { UploadDispositionCommand } from './uploadDisposition';
import {
  applyUploadDispositionWithRecovery,
  type ManagedUploadDispositionConnection,
  type UploadDispositionPersistenceResult,
} from './uploadDispositionCoordinator';

const DATABASE_NAME = 'mobility-telemetry-v1.sqlite';
let selectedDatabaseName = DATABASE_NAME;
let databaseSelectionQueue: Promise<void> = Promise.resolve();
export function selectTelemetryAccount(uid: string | null): Promise<void> {
  const selection = databaseSelectionQueue.catch(() => undefined).then(async () => {
    const next = uid ? `mobility-telemetry-${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, uid)}.sqlite` : DATABASE_NAME;
    if (next === selectedDatabaseName) return;
    const old = databasePromise;
    if (old) await (await old).closeAsync();
    databasePromise = undefined;
    selectedDatabaseName = next;
  });
  databaseSelectionQueue = selection;
  return selection;
}
/** Explicit privacy erasure bypasses append-only retention by destroying the
 * one validated app-owned database, never a directory or arbitrary path. */
export async function eraseLocalTelemetryForWithdrawal(): Promise<void> {
  const existing = databasePromise;
  if (existing) {
    const database = await existing;
    await database.closeAsync();
  }
  databasePromise = undefined;
  await SQLite.deleteDatabaseAsync(selectedDatabaseName);
}
const BACKGROUND_TASK_FAILURE_METADATA_KEY = 'background_task_failure_v1';

export type BackgroundTaskFailureCode =
  | 'native_task_error'
  | 'payload_invalid'
  | 'batch_too_large'
  | 'batch_processing_failed';

export type TripSessionSummary = {
  sessionId: string;
  startedAt: string;
  endedAt: string | null;
  state: 'recording' | 'stopped';
  nextEventSequence: number;
  nextSampleSequence: number;
  acceptedSampleCount: number;
  rejectedSampleCount: number;
  uploadEligibility: 'development_local_only' | 'server_bound';
  serverTripId?: string | null;
  consentRevisionId?: string | null;
  lastSampleAt: string | null;
};

type SessionRow = {
  session_id: string;
  started_at: string;
  ended_at: string | null;
  state: 'recording' | 'stopped';
  next_event_sequence: number;
  next_sample_sequence: number;
  accepted_sample_count: number;
  rejected_sample_count: number;
  upload_eligibility: 'development_local_only' | 'server_bound';
  server_trip_id: string | null;
  consent_revision_id: string | null;
  last_sample_at: string | null;
};

export type PreparedTripSessionIdentity = {
  clientSessionId: string;
  installationId: string;
};

export type ServerTripBinding = PreparedTripSessionIdentity & {
  tenantId: string;
  deviceId: string;
  tripId: string;
  consentRevisionId: string;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

function toSummary(row: SessionRow): TripSessionSummary {
  return {
    sessionId: row.session_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    state: row.state,
    nextEventSequence: row.next_event_sequence,
    nextSampleSequence: row.next_sample_sequence,
    acceptedSampleCount: row.accepted_sample_count,
    rejectedSampleCount: row.rejected_sample_count,
    uploadEligibility: row.upload_eligibility,
    serverTripId: row.server_trip_id,
    consentRevisionId: row.consent_revision_id,
    lastSampleAt: row.last_sample_at,
  };
}

export async function getTelemetryDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    const pendingDatabase = SQLite.openDatabaseAsync(selectedDatabaseName).then(async (database) => {
      try {
        await migrateTelemetryDatabaseCore(database);
        return database;
      } catch (error) {
        // A migration failure must never leave a connection with an uncertain
        // transaction in the cache. The next caller gets a clean connection
        // and can retry after a transient native SQLite failure.
        await database.closeAsync().catch(() => undefined);
        throw error;
      }
    });
    const retryableDatabase = pendingDatabase.catch((error) => {
      if (databasePromise === retryableDatabase) {
        databasePromise = undefined;
      }
      throw error;
    });
    databasePromise = retryableDatabase;
  }

  return databasePromise;
}

async function insertOutboxEvent(
  database: SQLite.SQLiteDatabase,
  event: {
    eventId: string;
    sessionId: string;
    eventSequence: number;
    sampleSequence?: number | null;
    eventType: 'session_started' | 'location_sample' | 'sample_rejected' | 'session_stopped';
    occurredAt: string;
    latitude?: number | null;
    longitude?: number | null;
    horizontalAccuracyM?: number | null;
    altitudeM?: number | null;
    speedMps?: number | null;
    headingDegrees?: number | null;
    isMockLocation?: boolean | null;
    payloadJson: string;
    deliveryScope: 'local_only' | 'telemetry_upload';
  },
): Promise<void> {
  await database.runAsync(
    `INSERT INTO trip_event_log (
      event_id, session_id, event_sequence, sample_sequence, event_type, occurred_at,
      latitude, longitude, horizontal_accuracy_m, altitude_m, speed_mps,
      heading_degrees, is_mock_location, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    event.eventId,
    event.sessionId,
    event.eventSequence,
    event.sampleSequence ?? null,
    event.eventType,
    event.occurredAt,
    event.latitude ?? null,
    event.longitude ?? null,
    event.horizontalAccuracyM ?? null,
    event.altitudeM ?? null,
    event.speedMps ?? null,
    event.headingDegrees ?? null,
    event.isMockLocation === null || event.isMockLocation === undefined
      ? null
      : Number(event.isMockLocation),
    event.payloadJson,
    new Date().toISOString(),
  );
  await database.runAsync(
    `INSERT INTO outbox_delivery (event_id, delivery_scope, state, attempt_count)
     VALUES (?, ?, ?, 0)`,
    event.eventId,
    event.deliveryScope,
    event.deliveryScope === 'telemetry_upload' ? 'pending' : 'not_applicable',
  );
}

export async function prepareTripSessionIdentity(): Promise<PreparedTripSessionIdentity> {
  const database = await getTelemetryDatabase();
  let installation = await database.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_metadata WHERE key = 'installation_id'`,
  );
  if (!installation) {
    const candidate = Crypto.randomUUID();
    await database.runAsync(
      `INSERT OR IGNORE INTO app_metadata (key, value) VALUES ('installation_id', ?)`,
      candidate,
    );
    installation = await database.getFirstAsync<{ value: string }>(
      `SELECT value FROM app_metadata WHERE key = 'installation_id'`,
    );
  }
  if (!installation) {
    throw new Error('INSTALLATION_ID_UNAVAILABLE');
  }
  return { clientSessionId: Crypto.randomUUID(), installationId: installation.value };
}

export async function startTripSession(
  serverBinding?: ServerTripBinding,
): Promise<TripSessionSummary> {
  const database = await getTelemetryDatabase();
  const identity = serverBinding ?? (await prepareTripSessionIdentity());
  const sessionId = identity.clientSessionId;
  const eventId = Crypto.randomUUID();
  const now = new Date().toISOString();

  await database.withExclusiveTransactionAsync(async (transaction) => {
    if (serverBinding) {
      await transaction.runAsync(
        `INSERT INTO trip_session_projection (
          session_id, installation_id, tenant_id, mobility_device_id,
          server_trip_id, consent_revision_id, upload_eligibility,
          started_at, state, next_event_sequence, next_sample_sequence,
          accepted_sample_count, rejected_sample_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'server_bound', ?, 'recording', 1, 0, 0, 0, ?)`,
        sessionId,
        identity.installationId,
        serverBinding.tenantId,
        serverBinding.deviceId,
        serverBinding.tripId,
        serverBinding.consentRevisionId,
        now,
        now,
      );
    } else {
      await transaction.runAsync(
        `INSERT INTO trip_session_projection (
          session_id, installation_id, upload_eligibility, started_at, state,
          next_event_sequence, next_sample_sequence,
          accepted_sample_count, rejected_sample_count, updated_at
        ) VALUES (?, ?, 'development_local_only', ?, 'recording', 1, 0, 0, 0, ?)`,
        sessionId,
        identity.installationId,
        now,
        now,
      );
    }
    await insertOutboxEvent(transaction, {
      eventId,
      sessionId,
      eventSequence: 0,
      eventType: 'session_started',
      occurredAt: now,
      payloadJson: JSON.stringify({ captureMode: 'manual', schemaVersion: 1 }),
      deliveryScope: 'local_only',
    });
  });

  return {
    sessionId,
    startedAt: now,
    endedAt: null,
    state: 'recording',
    nextEventSequence: 1,
    nextSampleSequence: 0,
    acceptedSampleCount: 0,
    rejectedSampleCount: 0,
    uploadEligibility: serverBinding ? 'server_bound' : 'development_local_only',
    serverTripId: serverBinding?.tripId ?? null,
    consentRevisionId: serverBinding?.consentRevisionId ?? null,
    lastSampleAt: null,
  };
}

export async function appendLocationSample(
  sessionId: string,
  sample: NormalizedLocationSample,
): Promise<TripSessionSummary> {
  const database = await getTelemetryDatabase();
  let updated: TripSessionSummary | undefined;

  await database.withExclusiveTransactionAsync(async (transaction) => {
    const row = await transaction.getFirstAsync<SessionRow>(
      `SELECT * FROM trip_session_projection
       WHERE session_id = ? AND state = 'recording'`,
      sessionId,
    );
    if (!row) {
      throw new Error('SESSION_NOT_RECORDING');
    }

    const persistedBoundary = Date.parse(row.last_sample_at ?? row.started_at);
    if (
      !Number.isFinite(persistedBoundary) ||
      !Number.isFinite(sample.timestamp) ||
      sample.timestamp <= persistedBoundary
    ) {
      throw new Error('SAMPLE_TIMESTAMP_NOT_MONOTONIC');
    }

    const eventId = Crypto.randomUUID();
    const occurredAt = new Date(sample.timestamp).toISOString();
    await insertOutboxEvent(transaction, {
      eventId,
      sessionId,
      eventSequence: row.next_event_sequence,
      sampleSequence: row.next_sample_sequence,
      eventType: 'location_sample',
      occurredAt,
      latitude: sample.latitude,
      longitude: sample.longitude,
      horizontalAccuracyM: sample.accuracy,
      altitudeM: sample.altitude,
      speedMps: sample.speed,
      headingDegrees: sample.heading,
      isMockLocation: sample.isMockLocation,
      payloadJson: JSON.stringify({ source: 'phone_gps', schemaVersion: 1 }),
      deliveryScope:
        row.upload_eligibility === 'server_bound' ? 'telemetry_upload' : 'local_only',
    });

    const updatedAt = new Date().toISOString();
    await transaction.runAsync(
      `UPDATE trip_session_projection
       SET next_event_sequence = next_event_sequence + 1,
           next_sample_sequence = next_sample_sequence + 1,
           accepted_sample_count = accepted_sample_count + 1,
           last_sample_at = ?,
           updated_at = ?
       WHERE session_id = ?`,
      occurredAt,
      updatedAt,
      sessionId,
    );

    updated = {
      ...toSummary(row),
      nextEventSequence: row.next_event_sequence + 1,
      nextSampleSequence: row.next_sample_sequence + 1,
      acceptedSampleCount: row.accepted_sample_count + 1,
      lastSampleAt: occurredAt,
    };
  });

  if (!updated) {
    throw new Error('SAMPLE_APPEND_FAILED');
  }
  return updated;
}

export async function recordRejectedSample(
  sessionId: string,
  reason: SampleRejectionReason,
): Promise<TripSessionSummary> {
  const database = await getTelemetryDatabase();
  let updated: TripSessionSummary | undefined;

  await database.withExclusiveTransactionAsync(async (transaction) => {
    const row = await transaction.getFirstAsync<SessionRow>(
      `SELECT * FROM trip_session_projection
       WHERE session_id = ? AND state = 'recording'`,
      sessionId,
    );
    if (!row) {
      throw new Error('SESSION_NOT_RECORDING');
    }

    const occurredAt = new Date().toISOString();
    await insertOutboxEvent(transaction, {
      eventId: Crypto.randomUUID(),
      sessionId,
      eventSequence: row.next_event_sequence,
      eventType: 'sample_rejected',
      occurredAt,
      payloadJson: JSON.stringify({ reason, schemaVersion: 1 }),
      deliveryScope: 'local_only',
    });
    await transaction.runAsync(
      `UPDATE trip_session_projection
       SET next_event_sequence = next_event_sequence + 1,
           rejected_sample_count = rejected_sample_count + 1,
           updated_at = ?
       WHERE session_id = ?`,
      occurredAt,
      sessionId,
    );

    updated = {
      ...toSummary(row),
      nextEventSequence: row.next_event_sequence + 1,
      rejectedSampleCount: row.rejected_sample_count + 1,
    };
  });

  if (!updated) {
    throw new Error('REJECTED_SAMPLE_APPEND_FAILED');
  }
  return updated;
}

export async function stopTripSession(
  sessionId: string,
  reason: 'user_stopped' | 'watch_start_failed',
): Promise<TripSessionSummary> {
  const database = await getTelemetryDatabase();
  let stopped: TripSessionSummary | undefined;

  await database.withExclusiveTransactionAsync(async (transaction) => {
    const row = await transaction.getFirstAsync<SessionRow>(
      `SELECT * FROM trip_session_projection
       WHERE session_id = ? AND state = 'recording'`,
      sessionId,
    );
    if (!row) {
      throw new Error('SESSION_NOT_RECORDING');
    }

    const now = new Date().toISOString();
    await insertOutboxEvent(transaction, {
      eventId: Crypto.randomUUID(),
      sessionId,
      eventSequence: row.next_event_sequence,
      eventType: 'session_stopped',
      occurredAt: now,
      payloadJson: JSON.stringify({ reason, schemaVersion: 1 }),
      deliveryScope: 'local_only',
    });
    await transaction.runAsync(
      `UPDATE trip_session_projection
       SET ended_at = ?, state = 'stopped',
           next_event_sequence = next_event_sequence + 1, updated_at = ?
       WHERE session_id = ?`,
      now,
      now,
      sessionId,
    );

    stopped = {
      ...toSummary(row),
      endedAt: now,
      state: 'stopped',
      nextEventSequence: row.next_event_sequence + 1,
    };
  });

  if (!stopped) {
    throw new Error('SESSION_STOP_FAILED');
  }
  return stopped;
}

export async function getActiveTripSession(): Promise<TripSessionSummary | null> {
  const database = await getTelemetryDatabase();
  const row = await database.getFirstAsync<SessionRow>(
    `SELECT * FROM trip_session_projection
     WHERE state = 'recording'
     ORDER BY started_at DESC
     LIMIT 1`,
  );
  return row ? toSummary(row) : null;
}

export async function hasBackgroundTaskFailure(): Promise<boolean> {
  const database = await getTelemetryDatabase();
  const row = await database.getFirstAsync<{ present: number }>(
    `SELECT 1 AS present FROM app_metadata WHERE key = ?`,
    BACKGROUND_TASK_FAILURE_METADATA_KEY,
  );
  return row?.present === 1;
}

export async function recordBackgroundTaskFailure(
  code: BackgroundTaskFailureCode,
): Promise<void> {
  const database = await getTelemetryDatabase();
  const value = JSON.stringify({
    schemaVersion: 1,
    code,
    occurredAt: new Date().toISOString(),
  });
  await database.runAsync(
    `INSERT INTO app_metadata (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    BACKGROUND_TASK_FAILURE_METADATA_KEY,
    value,
  );
}

export async function clearBackgroundTaskFailure(): Promise<void> {
  const database = await getTelemetryDatabase();
  await database.runAsync(
    `DELETE FROM app_metadata WHERE key = ?`,
    BACKGROUND_TASK_FAILURE_METADATA_KEY,
  );
}

export async function getPendingUploadCount(): Promise<number> {
  const database = await getTelemetryDatabase();
  const row = await database.getFirstAsync<{ count: number }>(
    `SELECT
       (SELECT COUNT(*) FROM outbox_delivery
        WHERE delivery_scope = 'telemetry_upload' AND state = 'pending')
       +
       (SELECT COALESCE(SUM(sample_count), 0) FROM telemetry_upload_batch
        WHERE state IN ('pending', 'leased')) AS count`,
  );
  return row?.count ?? 0;
}

export async function materializeNextUploadBatch(): Promise<UploadBatchMaterializationResult> {
  await getTelemetryDatabase();
  const connection = await SQLite.openDatabaseAsync(selectedDatabaseName, {
    useNewConnection: true,
  });
  try {
    await connection.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    const foreignKeys = await connection.getFirstAsync<{ foreign_keys: number }>(
      'PRAGMA foreign_keys',
    );
    if (foreignKeys?.foreign_keys !== 1) {
      throw new Error('UPLOAD_DATABASE_FOREIGN_KEYS_DISABLED');
    }

    return await materializeNextUploadBatchCore(
      {
        withExclusiveTransactionAsync: async (task) => {
          await connection.execAsync('BEGIN IMMEDIATE;');
          try {
            await task(connection);
            await connection.execAsync('COMMIT;');
          } catch (error) {
            await connection.execAsync('ROLLBACK;').catch(() => undefined);
            throw error;
          }
        },
      },
      {
        createClientBatchId: () => Crypto.randomUUID(),
        now: () => new Date().toISOString(),
        sha256: (body) =>
          Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body),
      },
    );
  } finally {
    await connection.closeAsync();
  }
}

export async function leaseNextUploadBatch(): Promise<UploadLeasePersistenceResult> {
  await getTelemetryDatabase();
  return leaseNextUploadBatchWithRecovery({
    openWriter: openUploadPersistenceConnection,
    openReader: openUploadPersistenceConnection,
    leaseDependencies: {
      createLeaseOwnerId: () => Crypto.randomUUID(),
      now: () => new Date().toISOString(),
      leaseExpiresAt: (now) =>
        new Date(Date.parse(now) + 2 * 60 * 1_000).toISOString(),
      sha256: (body) =>
        Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body),
    },
  });
}

type ManagedUploadPersistenceConnection = ManagedUploadDispositionConnection &
  ManagedUploadLeaseConnection;

async function openUploadPersistenceConnection(): Promise<ManagedUploadPersistenceConnection> {
  const connection = await SQLite.openDatabaseAsync(selectedDatabaseName, {
    useNewConnection: true,
  });
  return {
    execAsync: (source) => connection.execAsync(source),
    closeAsync: () => connection.closeAsync(),
    getFirstAsync: <T,>(source: string, ...params: Array<string | number | null>) =>
      connection.getFirstAsync<T>(source, ...params),
    getAllAsync: <T,>(source: string, ...params: Array<string | number | null>) =>
      connection.getAllAsync<T>(source, ...params),
    runAsync: async (source: string, ...params: Array<string | number | null>) => {
      const result = await connection.runAsync(source, ...params);
      return { changes: result.changes };
    },
  };
}

export async function applyUploadDisposition(
  command: UploadDispositionCommand,
): Promise<UploadDispositionPersistenceResult> {
  await getTelemetryDatabase();
  return applyUploadDispositionWithRecovery(
    {
      openWriter: openUploadPersistenceConnection,
      openReader: openUploadPersistenceConnection,
    },
    command,
  );
}
