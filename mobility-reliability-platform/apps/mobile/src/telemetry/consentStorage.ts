import { getTelemetryDatabase } from './database';
import type { ConsentOutboxStorage, PendingConsentRevocation } from './consentOutbox';
const key = 'precise_location_revocation_v1';
const consentStateKey = 'precise_location_local_consent_v1';
export async function isLocalConsentRevoked() {
  return Boolean(await (await getTelemetryDatabase()).getFirstAsync('SELECT 1 FROM app_metadata WHERE key = ? AND value = ?', consentStateKey, 'withdrawn'));
}
export async function markLocalConsentGranted() {
  await (await getTelemetryDatabase()).runAsync('DELETE FROM app_metadata WHERE key = ?', consentStateKey);
}
export const consentOutboxStorage: ConsentOutboxStorage = {
  async read() {
    const row = await (await getTelemetryDatabase()).getFirstAsync<{ value: string }>('SELECT value FROM app_metadata WHERE key = ?', key);
    if (!row) return null;
    const entry = JSON.parse(row.value) as PendingConsentRevocation;
    if (typeof entry.uid !== 'string' || !entry.uid || typeof entry.idempotencyKey !== 'string' || typeof entry.policyVersion !== 'string') throw new Error('CONSENT_OUTBOX_INVALID');
    return entry;
  },
  async write(entry) {
    await (await getTelemetryDatabase()).withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('INSERT INTO app_metadata (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', consentStateKey, 'withdrawn');
      await tx.runAsync('INSERT INTO app_metadata (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(entry));
    });
  },
  async remove(idempotencyKey) {
    const db = await getTelemetryDatabase();
    await db.runAsync("DELETE FROM app_metadata WHERE key = ? AND json_extract(value, '$.idempotencyKey') = ?", key, idempotencyKey);
  },
};
