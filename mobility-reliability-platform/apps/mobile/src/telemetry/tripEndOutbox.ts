import { getTelemetryDatabase } from './database';
import type { TelemetryCommandRepository } from '../product/repository';
import { currentTelemetryAccount } from './privacyRuntime';
type End = { uid: string; tripId: string; clientSessionId: string };
export async function queueTripEnd(uid: string, tripId: string, clientSessionId: string) {
  const entry: End = { uid, tripId, clientSessionId };
  await (await getTelemetryDatabase()).runAsync('INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)', `trip_end_v1:${tripId}`, JSON.stringify(entry));
}
export async function flushTripEnds(telemetry: TelemetryCommandRepository) {
  const uid = telemetry.getOwnerUid?.();
  if (!uid || currentTelemetryAccount() !== uid) return;
  const db = await getTelemetryDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM app_metadata WHERE key LIKE 'trip_end_v1:%' ORDER BY key");
  for (const row of rows) {
    const entry = JSON.parse(row.value) as End;
    if (entry.uid !== uid || currentTelemetryAccount() !== uid) throw new Error('TRIP_END_ACCOUNT_MISMATCH');
    await telemetry.endTrip({ tripId: entry.tripId, clientSessionId: entry.clientSessionId });
    if (currentTelemetryAccount() !== uid) throw new Error('TRIP_END_ACCOUNT_MISMATCH');
    await db.runAsync('DELETE FROM app_metadata WHERE key = ? AND value = ?', row.key, row.value);
  }
}
