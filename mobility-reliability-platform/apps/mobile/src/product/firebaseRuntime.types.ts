import type { ProductRepository } from './repository';
import type { AccountDeletionApi, AccountDeletionStatus } from './accountDeletion';

export type FirebaseRuntimePhase = 'checking' | 'signed_out' | 'verification_sent' | 'ready' | 'error';
export type FirebaseInitializationStage = 'auth_event' | 'capture_stop' | 'local_account' | 'identity_tokens' | 'account_status' | 'withdrawal_cleanup';

export type ProductRuntime = {
  phase: FirebaseRuntimePhase;
  repository: ProductRepository | null;
  error: string | null;
  isProduction: boolean;
  accountDeletion?: AccountDeletionApi;
  accountDeletionStatus?: AccountDeletionStatus | null;
  authenticated?: boolean;
  initializationStage?: FirebaseInitializationStage | null;
  retryInitialization(): void;
  sendVerificationCode(phoneNumber: string, phoneAuthConsent: boolean): Promise<void>;
  confirmVerificationCode(code: string): Promise<void>;
  resetVerification(): void;
  signOut(): Promise<void>;
};
