import { useMemo } from 'react';

import { createBoothRepository } from './boothRepository';
import type { ProductRuntime } from './firebaseRuntime.types';

export function useProductRuntime(): ProductRuntime {
  const repository = useMemo(() => createBoothRepository(
    typeof window === 'undefined' ? '' : window.location.search,
  ), []);
  return {
    phase: 'ready',
    repository,
    error: null,
    isProduction: false,
    async sendVerificationCode() {},
    async confirmVerificationCode() {},
    resetVerification() {},
    async signOut() {},
    retryInitialization() {},
  };
}
