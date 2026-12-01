import { describe, expect, it } from 'vitest';
import { demoDevice } from './data';
import { maintenancePriorities, maintenanceState, maintenanceTips, validMaintenance } from './maintenance';

describe('maintenance advice', () => {
  it('orders inspection navigation by personal history without inventing risk or dates', () => {
    const snapshot = structuredClone(demoDevice.maintenance!);
    snapshot.parts.forEach((part) => { part.historyCount = part.component === 'brakes' ? 5 : 0; });
    const result = maintenancePriorities(snapshot);
    expect(result).toHaveLength(3);
    expect(result[0].code).toBe('brakes');
    expect(result[0].reason).toContain('5건');
    expect(result.map((part) => part.code)).not.toContain('other');
    expect(snapshot.parts[0].component).toBe(demoDevice.maintenance!.parts[0].component);
  });
  it('provides basic checks when personal or aggregate data is unavailable', () => {
    const result = maintenancePriorities(undefined);
    expect(result.map((part) => part.code)).toEqual(['wheel_tire', 'brakes', 'battery']);
    expect(result.every((part) => part.count === 0 && part.reason.includes('기본 점검'))).toBe(true);
  });
  it('validates device binding and rejects malformed references', () => {
    expect(validMaintenance(demoDevice.maintenance, demoDevice.id)).toBe(true);
    expect(validMaintenance(demoDevice.maintenance, 'someone-else')).toBe(false);
    const bad = structuredClone(demoDevice.maintenance!); bad.parts[0].medianDays = Infinity;
    expect(validMaintenance(bad, demoDevice.id)).toBe(false);
  });
  it('does not interpret missing or old history as healthy', () => {
    const now = Date.parse('2026-10-22T00:00:00Z');
    expect(maintenanceState(undefined, now, false)).toBe('unavailable');
    expect(maintenanceState(demoDevice.maintenance!.parts[2], now, false)).toBe('insufficient');
    expect(maintenanceState({ ...demoDevice.maintenance!.parts[1], lastRepairAt: '2025-01-01T00:00:00Z' }, now, false)).toBe('old_history');
  });
  it('rejects unsupported numeric estimates and future or inconsistent history', () => {
    for (const mutate of [
      (s: NonNullable<typeof demoDevice.maintenance>) => { s.parts[0].referenceDevices = 1; },
      (s: NonNullable<typeof demoDevice.maintenance>) => { s.parts[0].regressionDays = 30; },
      (s: NonNullable<typeof demoDevice.maintenance>) => { s.parts[1].lastRepairAt = '2099-01-01T00:00:00Z'; },
      (s: NonNullable<typeof demoDevice.maintenance>) => { s.referenceStatus = 'unavailable'; },
    ]) {
      const snapshot = structuredClone(demoDevice.maintenance!); mutate(snapshot);
      expect(validMaintenance(snapshot, demoDevice.id)).toBe(false);
    }
  });
  it('prioritizes present symptoms even without history', () => {
    expect(maintenanceState(undefined, Date.now(), true)).toBe('reported_issue');
  });
  it('falls back to aggregate only when actual reference statistics exist', () => {
    expect(maintenanceState(demoDevice.maintenance!.parts[0], Date.now(), false)).toBe('aggregate');
    expect(maintenanceState(demoDevice.maintenance!.parts[1], Date.parse('2026-10-22'), false)).toBe('personal_history');
  });
  it('selects weather/usage advice from explicit conditions', () => {
    expect(maintenanceTips(1, 'unspecified', false).map((tip) => tip.title)).toEqual(['추운 날 외출 전']);
    expect(maintenanceTips(7, 'stored', true).map((tip) => tip.title)).toEqual(['덥고 비가 잦은 시기', '오랜만에 사용하기 전', '비를 맞았을 때']);
    expect(maintenanceTips(10, 'frequent', false).map((tip) => tip.title)).toContain('자주 외출하는 편이라면');
  });
});
