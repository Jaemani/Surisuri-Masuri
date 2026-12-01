// @ts-expect-error Node's SQLite is test-only; Expo deliberately excludes Node types.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ database: null as any }));
vi.mock('./database', () => ({ getTelemetryDatabase: async () => mocks.database }));
import { consentOutboxStorage, isLocalConsentRevoked, markLocalConsentGranted } from './consentStorage';
let db: InstanceType<typeof DatabaseSync>;
beforeEach(() => {
  db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  mocks.database = {
    getFirstAsync: async (source: string, ...params: any[]) => db.prepare(source).get(...params) ?? null,
    runAsync: async (source: string, ...params: any[]) => db.prepare(source).run(...params),
    async withExclusiveTransactionAsync(task: (tx: any) => Promise<void>) {
      db.exec('BEGIN IMMEDIATE');
      try { await task(mocks.database); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
});
afterEach(() => db.close());
const entry = { uid: 'uid-a', idempotencyKey: 'revoke-command-a', policyVersion: '2026-10-15' };
describe('durable local withdrawn state', () => {
  it('remains withdrawn after acknowledgement, until explicit acknowledged grant', async () => {
    await consentOutboxStorage.write(entry); expect(await consentOutboxStorage.read()).toEqual(entry); expect(await isLocalConsentRevoked()).toBe(true);
    await consentOutboxStorage.remove(entry.idempotencyKey); expect(await consentOutboxStorage.read()).toBeNull(); expect(await isLocalConsentRevoked()).toBe(true);
    await markLocalConsentGranted(); expect(await isLocalConsentRevoked()).toBe(false);
  });
  it('persists withdrawn state and revocation command in one transaction', async () => {
    db.exec("CREATE TRIGGER reject_queue BEFORE INSERT ON app_metadata WHEN NEW.key = 'precise_location_revocation_v1' BEGIN SELECT RAISE(ABORT, 'synthetic disk error'); END");
    await expect(consentOutboxStorage.write(entry)).rejects.toThrow('synthetic disk error');
    expect(await consentOutboxStorage.read()).toBeNull(); expect(await isLocalConsentRevoked()).toBe(false);
  });
  it('a stale acknowledgement cannot remove a different command', async () => {
    await consentOutboxStorage.write(entry); await consentOutboxStorage.remove('another-command');
    expect(await consentOutboxStorage.read()).toEqual(entry); expect(await isLocalConsentRevoked()).toBe(true);
  });
});
