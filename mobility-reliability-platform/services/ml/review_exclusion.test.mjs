import { test } from 'node:test';
import assert from 'node:assert/strict';
import { excludedReviewRecord, isReviewIdentity } from './review_exclusion.mjs';

const markers = { devices: new Set(['review-device']), people: new Set(['review-person']), uids: new Set(['review-uid']) };
test('native repair without fixture marker is excluded by referenced marked device', () => {
  assert.equal(excludedReviewRecord('request-random', { source: 'native', device_id: 'review-device' }, markers), true);
});
test('review id prefix or explicit scope always excludes', () => {
  assert.equal(excludedReviewRecord('app-review-v1-repair', {}, markers), true);
  assert.equal(excludedReviewRecord('random', { scopeTest: 'app-store-review' }, markers), true);
});
test('marked person or actor UID excludes without document marker', () => {
  assert.equal(excludedReviewRecord('random', { person_id: 'review-person' }, markers), true);
  assert.equal(excludedReviewRecord('random', { actor_uid: 'review-uid' }, markers), true);
});
test('ordinary repair is retained regardless of native source', () => {
  assert.equal(excludedReviewRecord('random', { source: 'native', device_id: 'ordinary-device' }, markers), false);
});
test('dedicated mock tenant, exact reserved UID and explicit fixture tags exclude future native records', () => {
  for (const data of [{ tenant_id: '019a0180-1a10-7ef1-8e01-000000000001' }, { tenantId: '019a0180-1a10-7ef1-8e01-000000000001' }, { scopeTest: 'reviewer', exclude_from_model: true }, { exclude_from_model: true }, { actor_uid: 'surisuri-review-beneficiary-v1' }, { firebase_uid: 'surisuri-review-repairer-v1' }]) assert.equal(excludedReviewRecord('ordinary-id', data, markers), true);
  assert.equal(isReviewIdentity('surisuri-review-beneficiary-v1'), true);
});
test('ordinary IDs containing review words or near-match tenant/UID remain eligible', () => {
  for (const id of ['device-review-valid', 'my-surisuri-review-beneficiary-v1-copy', '019a0180-1a10-7ef1-8e01-000000000010']) assert.equal(isReviewIdentity(id), false);
  assert.equal(excludedReviewRecord('ordinary', { tenant_id: '019a0180-1a10-7ef1-8e01-000000000010', scopeTest: 'reviewer-ish', exclude_from_model: 'true', firebase_uid: 'surisuri-review-beneficiary-v10' }, markers), false);
});
