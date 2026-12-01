import { describe, expect, test } from 'vitest';
import { activeWindow, expiredOrInvalid, timestampMillis } from '../src/validity.js';

describe('authorization validity', () => {
  const now = Date.parse('2026-09-10T00:00:00Z');
  const from = '2026-09-09T00:00:00Z';
  test.each([undefined, null])('allows an omitted optional expiry (%s)', (expiry) => {
    expect(activeWindow(from, expiry, now)).toBe(true);
  });
  test.each(['invalid', '', 0, {}, { toMillis: () => NaN }, { toMillis: () => Infinity }, { toMillis: () => { throw new Error('bad timestamp'); } }])('rejects malformed supplied dates (%s)', (value) => {
    expect(timestampMillis(value)).toBeUndefined();
    expect(activeWindow(value, undefined, now)).toBe(false);
    expect(activeWindow(from, value, now)).toBe(false);
    expect(expiredOrInvalid(value, now)).toBe(true);
  });
  test('uses a closed start and open end interval', () => {
    expect(activeWindow({ toMillis: () => now }, { toMillis: () => now + 1 }, now)).toBe(true);
    expect(activeWindow(from, { toMillis: () => now }, now)).toBe(false);
    expect(activeWindow({ toMillis: () => now + 1 }, undefined, now)).toBe(false);
    expect(activeWindow(from, null, NaN)).toBe(false);
  });
});
