import { describe, expect, it } from 'vitest';
import { projectMaintenance, type MaintenanceEvent } from '../src/maintenance-projection.js';

const event = (deviceId: string, day: number, tenantId = 'tenant-a'): MaintenanceEvent => ({
  id: `${deviceId}-${day}`, tenantId, deviceId, occurredAt: new Date(Date.UTC(2024, 0, day)).toISOString(),
  components: ['brakes'], quality: 'verified',
});
const reference = Array.from({ length: 5 }, (_, i) => [1, 31, 61, 91, 121].map((day) => event(`d${i}`, day))).flat();
const project = (override = {}) => projectMaintenance({ tenantId: 'tenant-a', deviceId: 'd0', asOf: '2026-10-22T00:00:00Z', ownEvents: reference.filter((r) => r.deviceId === 'd0'), referenceEvents: reference, referenceStatus: 'available', ...override });

describe('tenant-bound maintenance projection', () => {
  it('fits constant recurrence and returns no safety deadline or probability', () => {
    const report = project(), part = report.parts.find((p) => p.component === 'brakes')!;
    expect(part.historyCount).toBe(5); expect(part.medianDays).toBe(30);
    expect(part.regressionDays).toBe(30); expect(part.referencePairs).toBe(20);
    expect(JSON.stringify(report)).not.toContain('riskProbability');
    expect(JSON.stringify(report)).not.toContain('deviceId":"d1');
  });
  it('does not mix another tenant or another beneficiary history', () => {
    const report = project({ ownEvents: [...reference, event('d0', 500, 'tenant-b')], referenceEvents: reference.map((r) => ({ ...r, tenantId: 'tenant-b' })) });
    const part = report.parts.find((p) => p.component === 'brakes')!;
    expect(part.historyCount).toBe(5); expect(part.referencePairs).toBe(0); expect(part.regressionDays).toBeNull();
  });
  it('does not manufacture intervals from final events or unsupported battery history', () => {
    const report = project({ ownEvents: [event('d0', 1)], referenceEvents: [event('d0', 1)] });
    expect(report.parts.every((part) => part.medianDays === null && part.regressionDays === null)).toBe(true);
  });
  it('does not count same-time duplicates or future events', () => {
    const report = project({ ownEvents: [...reference.filter((r) => r.deviceId === 'd0'), event('d0', 1), { ...event('d0', 1), occurredAt: '2027-01-01T00:00:00Z' }] });
    expect(report.parts.find((p) => p.component === 'brakes')!.historyCount).toBe(5);
  });
  it('keeps personal history when aggregate is unavailable or truncated', () => {
    for (const referenceStatus of ['unavailable', 'limited'] as const) {
      const report = project({ referenceStatus });
      expect(report.parts.find((p) => p.component === 'brakes')!.historyCount).toBe(5);
      expect(report.parts.every((p) => p.medianDays === null && p.regressionDays === null)).toBe(true);
    }
  });
  it('marks legacy history and suppresses small aggregate groups', () => {
    const report = project({ ownEvents: [ { ...event('d0', 1), quality: 'legacy_unverified' } ], referenceEvents: reference.filter((r) => r.deviceId !== 'd4') });
    const part = report.parts.find((p) => p.component === 'brakes')!;
    expect(part.includesLegacyHistory).toBe(true); expect(part.medianDays).toBeNull();
    expect(report.dataThrough).toBeNull();
  });
  it('does not disclose the date of an unsupported component through aggregate metadata', () => {
    const report = project({ referenceEvents: [...reference, { ...event('single', 500), components: ['battery'] }] });
    expect(report.dataThrough).toBe(event('d0', 121).occurredAt);
  });
});
