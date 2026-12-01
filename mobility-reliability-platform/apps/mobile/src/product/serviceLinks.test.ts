import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicServiceUrl, serviceLinks } from './serviceLinks';

describe('public service links', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('uses verified published pages when build variables are absent or blank', () => {
    vi.stubEnv('EXPO_PUBLIC_SUPPORT_URL', '');
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_URL', undefined);
    expect(serviceLinks()).toEqual({ support: 'https://surisuri-support.web.app/', privacy: 'https://surisuri-support.web.app/privacy.html' });
  });
  it('does not silently accept an unsafe explicit override', () => {
    vi.stubEnv('EXPO_PUBLIC_SUPPORT_URL', 'http://localhost:19006');
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_URL', 'https://example.com');
    expect(serviceLinks()).toEqual({ support: null, privacy: null });
  });
  it.each([undefined, '', 'http://support.org', 'javascript:alert(1)', 'https://localhost/', 'https://127.0.0.1/', 'https://[::1]/', 'https://example.com/', 'https://support.test/', 'https://user:password@support.org/', 'https://surisuri-booth.web.app/'])('rejects unsuitable URL %s', (value) => {
    expect(publicServiceUrl(value)).toBeNull();
  });
  it('accepts a public HTTPS page (availability is verified separately)', () => {
    expect(publicServiceUrl(' https://support.surisuri.org/privacy ')).toBe('https://support.surisuri.org/privacy');
  });
});
