import { describe, expect, it } from 'vitest';
import { reviewMaintenanceReference } from '../src/review-maintenance-reference.js';
import { projectMaintenance } from '../src/maintenance-projection.js';

const tenantId = '019a0180-1a10-7ef1-8e01-000000000001';
const deviceId = '019a0180-1a10-7ef1-8e01-000000000003';
describe('isolated review maintenance cohort', () => {
  it('requires exact tenant, device and owned fixture', () => {
    expect(reviewMaintenanceReference('production', deviceId, true)).toBeNull();
    expect(reviewMaintenanceReference(tenantId, 'another-device', true)).toBeNull();
    expect(reviewMaintenanceReference(tenantId, deviceId, false)).toBeNull();
  });
  it('uses the ordinary projection for aggregates and personal regression', () => {
    const referenceEvents = reviewMaintenanceReference(tenantId, deviceId, true)!;
    const ownEvents = referenceEvents.filter((event) => event.deviceId === 'review-reference-device-3').map((event) => ({ ...event, deviceId }));
    const snapshot = projectMaintenance({ tenantId, deviceId, asOf: '2026-11-04T00:00:00Z', ownEvents, referenceEvents, referenceStatus: 'available' });
    for (const part of snapshot.parts.filter((part) => part.component !== 'other')) {
      expect(part.referenceDevices).toBe(6);
      expect(part.referencePairs).toBe(18);
      expect(part.medianDays).toBeGreaterThan(0);
      expect(part.regressionDays).not.toBeNull();
    }
    expect(snapshot.parts.find((part) => part.component === 'other')!.medianDays).toBeNull();
    expect(JSON.stringify(snapshot)).not.toContain('review-reference-device');
  });
});
