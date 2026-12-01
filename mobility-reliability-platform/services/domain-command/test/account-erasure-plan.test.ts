import { describe, expect, test } from 'vitest';
import { executeAccountErasure, planAccountErasure, type ErasureDocument } from '../src/account-erasure-plan.js';
import { requestDeletion } from '../src/account-deletion.js';

const request = requestDeletion('self', Date.parse('2026-10-15T00:00:00Z'));
const member = (tenant: string, uid = 'self', person = 'p1'): ErasureDocument => ({ path: `tenants/${tenant}/memberships/${uid}`, data: { tenant_id: tenant, firebase_uid: uid, person_id: person } });
const row = (tenant: string, path: string, data: Record<string, unknown>): ErasureDocument => ({ path: `tenants/${tenant}/${path}`, data: { tenant_id: tenant, ...data } });
describe('account erasure planning', () => {
  test('cannot claim complete inventory from partial source', () => {
    expect(() => planAccountErasure(request, { documents: [], objects: [], inventoryComplete: false })).toThrow();
  });
  test('covers own multi-tenant profiles but not other people or institution devices', () => {
    const documents = [member('a'), member('b', 'self', 'p2'), row('a', 'privatePeople/p1', { phone_e164: '+821000000000' }), row('b', 'privatePeople/p2', { legal_name: 'Private' }), row('a', 'privatePeople/other', { person_id: 'other' }), row('a', 'devices/d1', { device_id: 'd1' })];
    const plan = planAccountErasure(request, { documents, objects: [], inventoryComplete: true });
    expect(plan.deleteDocuments).toContain('tenants/a/privatePeople/p1');
    expect(plan.deleteDocuments).toContain('tenants/b/privatePeople/p2');
    expect(plan.deleteDocuments).not.toContain('tenants/a/privatePeople/other');
    expect(plan.deleteDocuments).not.toContain('tenants/a/devices/d1');
  });
  test('shared person identity fails before destructive plan', () => {
    expect(() => planAccountErasure(request, { documents: [member('a'), member('a', 'other')], objects: [], inventoryComplete: true })).toThrow();
  });
  test('deleting a repairer only redacts actor identity in another beneficiary repair', () => {
    const plan = planAccountErasure(request, { documents: [member('a', 'self', 'staff-person'), row('a', 'repairWorkOrders/other-repair', { requester_person_id: 'other-person', repairer_firebase_uid: 'self', issue_summary: 'other beneficiary issue' })], objects: [], inventoryComplete: true });
    expect(plan.deleteDocuments).not.toContain('tenants/a/repairWorkOrders/other-repair');
    expect(plan.redactDocuments[0]!.data).toMatchObject({ requester_person_id: 'other-person', repairer_firebase_uid: 'deleted_account', issue_summary: 'other beneficiary issue' });
  });
  test('cross-tenant field mismatch and unknown personally-linked collection fail closed', () => {
    expect(() => planAccountErasure(request, { documents: [member('a'), row('a', 'privatePeople/p1', { tenant_id: 'b' })], objects: [], inventoryComplete: true })).toThrow();
    expect(() => planAccountErasure(request, { documents: [member('a'), row('a', 'futureFeature/x', { person_id: 'p1' })], objects: [], inventoryComplete: true })).toThrow();
  });
  test('legacy user/contact, dependent reports and vehicle-linked free text are covered', () => {
    const documents = [{ path: 'users/u1', data: { firebaseUid: 'self', phoneNumber: 'private' } }, { path: 'vehicles/v1', data: { userId: 'u1', vehicleId: 'public1' } }, { path: 'repairs/r1', data: { vehicleId: 'v1', memo: 'private', billingPrice: 1000 } }, { path: 'selfChecks/s1', data: { vehicleId: 'v1' } }, { path: 'welfare_tasks/t1', data: { userId: 'u1', result: 'private' } }, { path: 'users/other', data: { firebaseUid: 'other', phoneNumber: 'other-private' } }];
    const plan = planAccountErasure(request, { documents, objects: [], inventoryComplete: true });
    expect(plan.deleteDocuments).toEqual(['selfChecks/s1', 'users/u1', 'welfare_tasks/t1']);
    expect(plan.researchExportScope).toMatchObject({ firebase_uid: request.firebase_uid, generation: request.generation, legacy_device_ids: ['public1', 'v1'], legacy_repair_ids: ['r1'] });
    expect(plan.researchExportScope?.alias_inventory_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(plan.redactDocuments).toEqual([{ path: 'vehicles/v1', data: { vehicleId: 'public1' }, mode: 'legacy_vehicle' }, { path: 'repairs/r1', data: { billingPrice: 1000, vehicleId: 'v1' }, mode: 'legacy_repair' }]);
    expect(plan.deleteDocuments).not.toContain('users/other');
  });
  test('unknown legacy personal collection still fails closed', () => {
    expect(() => planAccountErasure(request, { documents: [{ path: 'futurePrivateData/u1', data: { firebaseUid: 'self' } }], objects: [], inventoryComplete: true })).toThrow();
  });
  test('retained payload never copies notes, identity, free text or GPS', () => {
    const plan = planAccountErasure(request, { documents: [member('a'), row('a', 'repairWorkOrders/r1', { requester_person_id: 'p1', issue_summary: 'private note', created_by: 'self', status: 'completed', billed_amount_krw: 1000, work_items: [{ description: 'private' }], coordinates: [1, 2] }), row('a', 'repairWorkOrders/r1/statusHistory/s1', { actor_uid: 'self' })], objects: [], inventoryComplete: true });
    expect(plan.retainedRepairs[0]!.data).toEqual({ schema_version: 1, expires_at_ms: request.repair_retention_until_ms, status: 'completed', billed_amount_krw: 1000 });
    expect(JSON.stringify(plan.retainedRepairs)).not.toContain('self');
    expect(JSON.stringify(plan.retainedRepairs)).not.toContain('private');
    expect(plan.deleteDocuments).toContain('tenants/a/repairWorkOrders/r1/statusHistory/s1');
  });
  test('exact generation prevents deleting another trip or broad prefix', () => {
    const documents = [member('a'), row('a', 'trips/t1', { person_id: 'p1' })];
    const own = { bucket: 'soo-ri-telemetry-raw', path: 'telemetry/v2/tenants/a/devices/d1/trips/t1/year=2026/x.json.gz', generation: '123', tenantId: 'a', tripId: 't1' };
    const other = { ...own, path: 'telemetry/v2/tenants/a/devices/d1/trips/t2/year=2026/x.json.gz', tripId: 't2' };
    expect(planAccountErasure(request, { documents, objects: [own, other], inventoryComplete: true }).deleteObjects).toEqual([own]);
    expect(() => planAccountErasure(request, { documents, objects: [{ ...own, path: 'telemetry/' }], inventoryComplete: true })).toThrow();
  });
  test('GPS erases before ownership metadata and errors preserve retry', async () => {
    const events: string[] = [];
    const plan = { deleteDocuments: ['tenants/a/trips/t1'], deleteObjects: [{ bucket: 'soo-ri-telemetry-raw', path: 'p', generation: '1', tenantId: 'a', tripId: 't1' }], retainedRepairs: [], redactDocuments: [] };
    await executeAccountErasure(plan, { async writeRetainedRepair() {}, async redactDocument() {}, async deleteExactObject() { events.push('gps'); }, async deleteDocument() { events.push('trip'); }, async verifyAbsent() { events.push('verify'); } });
    expect(events).toEqual(['gps', 'trip', 'verify']);
    events.length = 0;
    await expect(executeAccountErasure(plan, { async writeRetainedRepair() {}, async redactDocument() {}, async deleteExactObject() { throw new Error('provider'); }, async deleteDocument() { events.push('trip'); }, async verifyAbsent() {} })).rejects.toThrow();
    expect(events).toEqual([]);
  });
});
