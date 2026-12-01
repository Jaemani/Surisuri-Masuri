import { describe, expect, it } from 'vitest';
import { normalizePhoneNumber } from './phoneNumber';
describe('international E164 and local Korean login', () => {
  it('preserves reserved international review phone syntax', () => { expect(normalizePhoneNumber('+1 (650) 555-0101')).toBe('+16505550101'); });
  it('normalizes local Korean numbers', () => { expect(normalizePhoneNumber('010-1234-5678')).toBe('+821012345678'); });
  it('preserves explicit Korean country code', () => { expect(normalizePhoneNumber('+82 10 1234 5678')).toBe('+821012345678'); });
  it.each(['+0123456789', '+1234567', '+1234567890123456', '16505550101', 'abc', ''])('rejects invalid phone %s', (value) => { expect(() => normalizePhoneNumber(value)).toThrow(); });
});
