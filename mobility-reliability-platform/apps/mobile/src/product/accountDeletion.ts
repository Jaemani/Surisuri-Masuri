export type AccountDeletionStatus = {
  state: 'pending' | 'processing' | 'failed' | 'completed' | 'cancelled';
  requestedAt: string;
  dueAt: string;
  repairRetentionUntil: string;
};
export type AccountDeletionApi = {
  status(): Promise<AccountDeletionStatus | null>;
  request(): Promise<AccountDeletionStatus>;
  cancel(): Promise<AccountDeletionStatus>;
};

export function createAccountDeletionApi(baseUrl: string, tokens: () => Promise<{ idToken: string | null; appCheckToken: string | null }>): AccountDeletionApi {
  async function call(action: 'status' | 'request' | 'cancel') {
    const identity = await tokens();
    if (!identity.idToken || !identity.appCheckToken) throw new Error('로그인 상태를 확인한 뒤 다시 시도해 주세요.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/manageAccountDeletion`, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${identity.idToken}`, 'X-Firebase-AppCheck': identity.appCheckToken },
        body: JSON.stringify({ action }),
      });
      const result = await response.json() as { deletion?: AccountDeletionStatus | null; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message ?? '탈퇴 요청을 처리하지 못했습니다. 다시 시도해 주세요.');
      const value = result.deletion;
      if (value === null && action === 'status') return null;
      if (!value || !['pending', 'processing', 'failed', 'completed', 'cancelled'].includes(value.state) ||
          ![value.requestedAt, value.dueAt, value.repairRetentionUntil].every((date) => Number.isFinite(Date.parse(date)))) {
        throw new Error('탈퇴 상태를 확인하지 못했습니다. 다시 시도해 주세요.');
      }
      return value;
    } finally { clearTimeout(timer); }
  }
  return { status: () => call('status'), request: async () => (await call('request'))!, cancel: async () => (await call('cancel'))! };
}
