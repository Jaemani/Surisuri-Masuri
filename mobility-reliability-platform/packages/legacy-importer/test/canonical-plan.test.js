import assert from 'node:assert/strict';
import test from 'node:test';

import { buildCanonicalPlan, deterministicUuidV7 } from '../src/canonical-plan.js';

const tenantId = deterministicUuidV7('tenant', 'seongdong');
const baseCollections = () => ({
  users: [
    { sourceDocId: 'user-a', firebaseUid: 'auth-a', name: '이용자 가', phoneNumber: '010-1234-5678', recipientType: '일반', supportedDistrict: '성동구', createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-02T00:00:00Z' },
    { sourceDocId: 'user-b', firebaseUid: 'missing-auth', name: '이용자 나', phoneNumber: '010-9876-5432', recipientType: '수급', supportedDistrict: '성동구', createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-02T00:00:00Z' },
  ],
  vehicles: [
    { sourceDocId: 'device-a', vehicleId: 'PUBLIC-A', userId: 'user-a', model: 'A', createdAt: '2025-01-03T00:00:00Z', updatedAt: '2025-01-03T00:00:00Z' },
    { sourceDocId: 'device-b', vehicleId: 'PUBLIC-B', userId: null, model: 'B', createdAt: '2025-01-03T00:00:00Z', updatedAt: '2025-01-03T00:00:00Z' },
    { sourceDocId: 'device-c', vehicleId: 'PUBLIC-C', userId: 'orphan', model: 'C', createdAt: '2025-01-03T00:00:00Z', updatedAt: '2025-01-03T00:00:00Z' },
  ],
  repairs: [
    { sourceDocId: 'repair-a', vehicleId: 'device-a', repairedAt: '2025-02-01T00:00:00Z', createdAt: '2025-02-02T00:00:00Z', updatedAt: '2025-02-02T00:00:00Z', repairStationCode: 'ST-1', repairCategories: ['타이어&튜브', '전자제어'], billingPrice: 50000, batteryVoltage: 24, isAccident: false },
    { sourceDocId: 'repair-invalid-date', vehicleId: 'device-a', repairedAt: { bad: true }, createdAt: '2025-02-02T00:00:00Z', updatedAt: '2025-02-02T00:00:00Z', repairStationCode: 'ST-1', repairCategories: ['기타'], billingPrice: 0 },
  ],
  selfChecks: [
    { sourceDocId: 'check-a', vehicleId: 'PUBLIC-A', createdAt: '2025-03-01T00:00:00Z', updatedAt: '2025-03-01T00:00:00Z', motorNoise: true },
    { sourceDocId: 'check-orphan', vehicleId: 'missing', createdAt: '2025-03-01T00:00:00Z', updatedAt: '2025-03-01T00:00:00Z' },
  ],
  guardians: [{ sourceDocId: 'guardian-orphan', userId: 'missing' }],
  repairStationsLegacy: [{ sourceDocId: 'station-a', code: 'ST-1', label: '수리센터', createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z' }],
  user_welfare_reports: [{ sourceDocId: 'report-a', summary: '검증되지 않은 과거 생성물' }],
  welfare_tasks: [{ sourceDocId: 'task-a', status: 'completed' }],
});

test('builds a deterministic additive canonical plan without inventing relationships or ledgers', () => {
  const input = { tenantId, collections: baseCollections(), authUids: new Set(['auth-a']) };
  const first = buildCanonicalPlan(input);
  const second = buildCanonicalPlan(input);
  assert.equal(first.manifestHash, second.manifestHash);
  assert.deepEqual(first.mappedCounts, {
    people: 2, memberships: 1, devices: 3, assignments: 1,
    repairs: 1, repairItems: 2, inspections: 1, observations: 16, stations: 1,
  });
  assert.equal(first.writes.some((write) => write.path.includes('/trips/')), false);
  assert.equal(first.writes.some((write) => write.path.includes('/subsidyAccounts/')), false);
  assert.equal(first.writes.some((write) => write.path.includes('/personRelationships/')), false);
  const devices = first.writes.filter((write) => /\/devices\//.test(write.path));
  assert.equal(devices.filter((write) => write.data.status === 'unassigned').length, 2);
  const repair = first.writes.find((write) => /\/repairs\/[^/]+$/.test(write.path));
  assert.equal(repair.data.source_quality, 'legacy_unverified');
  assert.equal(repair.data.cost_verification_status, 'unverified_legacy');
});

test('maps false or absent legacy self-check answers to not_observed, never normal', () => {
  const plan = buildCanonicalPlan({ tenantId, collections: baseCollections(), authUids: new Set(['auth-a']) });
  const observations = plan.writes.filter((write) => write.path.includes('/observations/'));
  assert.equal(observations.length, 16);
  assert.equal(observations.filter((write) => write.data.response_status === 'issue').length, 1);
  assert.equal(observations.filter((write) => write.data.response_status === 'not_observed').length, 15);
  assert.equal(observations.some((write) => write.data.response_status === 'normal'), false);
});

test('uses UUIDv7-shaped stable IDs and keeps PII out of public person documents', () => {
  const plan = buildCanonicalPlan({ tenantId, collections: baseCollections(), authUids: new Set(['auth-a']) });
  assert.match(plan.tenantId, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const publicPerson = plan.writes.find((write) => write.path.includes('/people/'));
  assert.equal('legal_name' in publicPerson.data, false);
  assert.equal('phone_e164' in publicPerson.data, false);
  const privatePerson = plan.writes.find((write) => write.path.includes('/privatePeople/'));
  assert.equal(privatePerson.data.phone_e164, '+821012345678');
});
