import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAccountDeletionApi } from './accountDeletion';
const status = { state: 'pending', requestedAt: '2026-10-15T00:00:00Z', dueAt: '2026-10-22T00:00:00Z', repairRetentionUntil: '2027-01-22T00:00:00Z' };
afterEach(() => vi.unstubAllGlobals());
describe('native account deletion HTTP client', () => {
  const api = () => createAccountDeletionApi('https://us-central1-soo-ri.cloudfunctions.net/', async () => ({ idToken: 'id', appCheckToken: 'attest' }));
  it('posts only action with both attestation and ID token', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ deletion: status }) })); vi.stubGlobal('fetch', fetch);
    expect(await api().request()).toEqual(status);
    expect(fetch).toHaveBeenCalledWith('https://us-central1-soo-ri.cloudfunctions.net/manageAccountDeletion', expect.objectContaining({ method: 'POST', body: '{"action":"request"}', headers: expect.objectContaining({ Authorization: 'Bearer id', 'X-Firebase-AppCheck': 'attest' }) }));
  });
  it('unavailable server is not shown as accepted deletion', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ error: { message: '아직 접수되지 않았습니다.' } }) })));
    await expect(api().request()).rejects.toThrow('아직 접수되지 않았습니다.');
  });
  it('missing authenticated account cannot mutate', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const signedOut = createAccountDeletionApi('https://example.com', async () => ({ idToken: null, appCheckToken: null }));
    await expect(signedOut.request()).rejects.toThrow(); expect(fetch).not.toHaveBeenCalled();
  });
  it('null status is legitimate absence but not successful deletion request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ deletion: null }) })));
    expect(await api().status()).toBeNull(); await expect(api().request()).rejects.toThrow();
  });
  it('malformed state or timestamps fail closed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ deletion: { ...status, dueAt: 'invalid' } }) })));
    await expect(api().status()).rejects.toThrow();
  });
});
