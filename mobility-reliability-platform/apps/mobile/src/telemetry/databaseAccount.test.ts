import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ open: vi.fn(), remove: vi.fn(), digest: vi.fn() }));
vi.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: mocks.digest, randomUUID: () => 'random' }));
vi.mock('expo-sqlite', () => ({ openDatabaseAsync: mocks.open, deleteDatabaseAsync: mocks.remove }));
vi.mock('./databaseMigration', () => ({ migrateTelemetryDatabaseCore: async () => undefined }));
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks();
  mocks.digest.mockImplementation(async (_algorithm, uid) => `hash-${uid}`);
  mocks.open.mockImplementation(async () => ({ closeAsync: vi.fn(async () => undefined) }));
});
describe('per-account native SQLite boundary', () => {
  it('quarantines legacy unbound data and opens distinct files for each UID', async () => {
    const db = await import('./database'); const legacy = await db.getTelemetryDatabase();
    await db.selectTelemetryAccount('a'); const accountA = await db.getTelemetryDatabase();
    await db.selectTelemetryAccount('b'); await db.getTelemetryDatabase();
    expect(mocks.open.mock.calls.map((call) => call[0])).toEqual(['mobility-telemetry-v1.sqlite', 'mobility-telemetry-hash-a.sqlite', 'mobility-telemetry-hash-b.sqlite']);
    expect(legacy.closeAsync).toHaveBeenCalledOnce(); expect(accountA.closeAsync).toHaveBeenCalledOnce();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it('serializes rapid account switches even when UID hashing is delayed', async () => {
    let release!: (value: string) => void;
    mocks.digest.mockImplementationOnce(() => new Promise<string>((resolve) => { release = resolve; }));
    const db = await import('./database');
    const first = db.selectTelemetryAccount('a'); const second = db.selectTelemetryAccount('b');
    await vi.waitFor(() => expect(release).toBeTypeOf('function')); release('hash-a');
    await Promise.all([first, second]); await db.getTelemetryDatabase();
    expect(mocks.open).toHaveBeenCalledWith('mobility-telemetry-hash-b.sqlite');
  });
  it('withdrawal deletes only the selected UID database, never a directory or another account', async () => {
    const db = await import('./database'); await db.selectTelemetryAccount('a'); await db.getTelemetryDatabase();
    await db.eraseLocalTelemetryForWithdrawal();
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith('mobility-telemetry-hash-a.sqlite');
  });
});
