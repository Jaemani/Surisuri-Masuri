import { maintenanceComponents, type MaintenanceEvent } from './maintenance-projection.js';

const reviewTenant = '019a0180-1a10-7ef1-8e01-000000000001';
const reviewDevice = '019a0180-1a10-7ef1-8e01-000000000003';

/** Isolated test cohort: never persisted, exported, or used by an operational tenant. */
export function reviewMaintenanceReference(tenantId: string, deviceId: string, ownedFixture: boolean): MaintenanceEvent[] | null {
  if (tenantId !== reviewTenant || deviceId !== reviewDevice || !ownedFixture) return null;
  const events: MaintenanceEvent[] = [];
  for (let device = 0; device < 6; device++) maintenanceComponents.filter((part) => part !== 'other').forEach((component, part) => {
    for (let visit = 0; visit < 4; visit++) events.push({
      id: `review-reference-${device}-${component}-${visit}`, tenantId,
      deviceId: `review-reference-device-${device}`,
      occurredAt: new Date(Date.UTC(2023, 0, 1) + visit * (180 + device * 35 + part * 8) * 86400000).toISOString(),
      components: [component], quality: 'verified' as const,
    });
  });
  return events;
}
