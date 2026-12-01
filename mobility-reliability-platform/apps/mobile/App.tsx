import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, SafeAreaView, StyleSheet, View } from 'react-native';

import { MaintenanceScreen } from './src/product/components/MaintenanceScreen';
import type { RepairCategory } from './src/product/repairIntake';
import { useTripRecorder } from './src/telemetry/useTripRecorder';
import { FirebaseSignInScreen } from './src/product/components/FirebaseSignInScreen';
import { RepairerScreen } from './src/product/components/RepairerScreen';
import {
  openPhoneSettings,
  UserDeviceScreen,
  UserHomeScreen,
  UserRepairScreen,
  UserSettingsScreen,
  UserSupportScreen,
} from './src/product/components/UserScreens';
import { BottomNavigation, colors, Text } from './src/product/components/ProductUi';
import { useProductRuntime } from './src/product/firebaseRuntime';
import { useProductData } from './src/product/useProductData';
import type { ProductRepository } from './src/product/repository';
import type { CreateRepairRequestInput, UserTab } from './src/product/types';
import { AccountDeletionScreen } from './src/product/components/AccountDeletionScreen';
import type { AccountDeletionApi } from './src/product/accountDeletion';
import { stopBackgroundLocation } from './src/telemetry/backgroundLocationRuntime';

export default function App() {
  const runtime = useProductRuntime();
  const [showAccountDeletion, setShowAccountDeletion] = useState(false);
  const pendingDeletion = runtime.accountDeletionStatus && runtime.accountDeletionStatus.state !== 'cancelled';
  if (runtime.authenticated && (showAccountDeletion || pendingDeletion) && runtime.accountDeletion) return <AccountDeletionScreen api={runtime.accountDeletion} onBack={() => { setShowAccountDeletion(false); void runtime.signOut(); }} beforeRequest={stopBackgroundLocation} onSignOut={runtime.signOut} />;

  if (runtime.phase !== 'ready' || !runtime.repository) {
    if (runtime.phase === 'checking') return <ProductLoading label="Firebase 계정을 확인하고 있어요…" />;
    if (runtime.phase === 'error') return <ProductError message={runtime.error} onRetry={runtime.retryInitialization} onSignOut={runtime.authenticated ? () => void runtime.signOut() : undefined} onDeleteAccount={runtime.authenticated && runtime.accountDeletion ? () => setShowAccountDeletion(true) : undefined} />;
    return (
      <FirebaseSignInScreen
        error={runtime.error}
        onConfirmCode={runtime.confirmVerificationCode}
        onReset={runtime.resetVerification}
        onSendCode={runtime.sendVerificationCode}
        phase={runtime.phase}
      />
    );
  }

  return <ProductApp isProduction={runtime.isProduction} onSignOut={runtime.signOut} repository={runtime.repository} accountDeletion={runtime.accountDeletion} />;
}

function ProductApp({ repository, isProduction, onSignOut, accountDeletion }: { repository: ProductRepository; isProduction: boolean; onSignOut(): Promise<void>; accountDeletion?: AccountDeletionApi }) {
  const recorder = useTripRecorder(repository.telemetry);
  const product = useProductData(repository);
  const [activeTab, setActiveTab] = useState<UserTab>('home');
  const [repairCategory, setRepairCategory] = useState<RepairCategory | undefined>(undefined);
  const [deleting, setDeleting] = useState(false);
  const safeSignOut = async () => { await recorder.suspendCapture(); await onSignOut(); };
  if (deleting && accountDeletion) return <AccountDeletionScreen api={accountDeletion} onBack={() => setDeleting(false)} beforeRequest={recorder.suspendCapture} onSignOut={safeSignOut} />;

  const switchToRepairer = () => void product.setRole('repairer');
  const switchToUser = () => {
    void product.setRole('user');
    setActiveTab('home');
  };

  const stopWithConfirmation = () => {
    if (Platform.OS === 'web') {
      void recorder.stop();
      return;
    }
    Alert.alert('이동 기록을 마칠까요?', '마친 뒤에도 지금까지의 기록은 내 기기에서 확인할 수 있어요.', [
      { text: '계속 기록', style: 'cancel' },
      { text: '기록 마치기', style: 'destructive', onPress: () => void recorder.stop() },
    ]);
  };

  const startWithConsent = () => {
    const disclosure = '선택 기능입니다. 이동 기록을 켜면 정밀 위치·시간·속도를 수집해 이동 사용량과 점검 안내에 사용하고 서비스 서버로 전달합니다. 기록을 마치면 수집이 꺼집니다. 앱을 다시 열거나 로그인해도 자동으로 켜지지 않습니다. 설정에서 언제든 동의를 철회할 수 있으며, 동의하지 않아도 수리·지원 서비스를 이용할 수 있습니다.';
    if (Platform.OS === 'web') { void recorder.start(); return; }
    Alert.alert('GPS 이동 기록을 켤까요?', disclosure, [
      { text: '취소', style: 'cancel' },
      { text: '동의하고 기록 시작', onPress: () => void recorder.start() },
    ]);
  };

  if (product.phase === 'error') {
    return <ProductError onRetry={() => void product.refresh()} onDeleteAccount={accountDeletion ? () => setDeleting(true) : undefined} />;
  }

  if (product.phase === 'loading' || !product.view) {
    return <ProductLoading />;
  }

  const view = product.view;

  if (view.role === 'repairer') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="dark" />
        <RepairerScreen jobs={view.repairJobs} displayName={view.displayName} isDemo={view.isDemo} onSwitchToUser={switchToUser} onTransition={product.transitionRepairJob} onRefresh={product.refresh} />
        {accountDeletion ? <Text accessibilityRole="button" onPress={() => setDeleting(true)} style={styles.retry}>회원 탈퇴</Text> : null}
      </SafeAreaView>
    );
  }

  const openRepairs = () => { setRepairCategory(undefined); setActiveTab('repairs'); };
  const requestMaintenance = (category: RepairCategory) => { setRepairCategory(category); setActiveTab('repairs'); };
  const createRequest = (input: CreateRepairRequestInput) => product.createRepairRequest(input);

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.body}>
        {activeTab === 'home' ? (
          <UserHomeScreen
            state={recorder.state}
            lastCompletedSession={recorder.state.lastCompletedSession}
            displayName={view.displayName}
            request={view.repairRequest}
            device={view.device}
            subsidy={view.subsidy}
            onStart={startWithConsent}
            onResume={() => void recorder.resume()}
            onStop={stopWithConfirmation}
            onOpenRepairs={openRepairs}
          />
        ) : activeTab === 'repairs' ? (
          <UserRepairScreen initialCategory={repairCategory} isDemo={view.isDemo} request={view.repairRequest} onCreateRequest={createRequest} onRefresh={product.refresh} />
        ) : activeTab === 'maintenance' ? (
          <MaintenanceScreen key={view.device.id} device={view.device} onOpenRepairs={requestMaintenance} loadMaintenance={repository.getMaintenance ? () => repository.getMaintenance!() : undefined} />
        ) : activeTab === 'device' ? (
          <UserDeviceScreen device={view.device} onOpenRepairs={openRepairs} />
        ) : activeTab === 'support' ? (
          <UserSupportScreen subsidy={view.subsidy} />
        ) : (
          <UserSettingsScreen
            displayName={view.displayName}
            state={recorder.state}
            onEnableBackground={() => void recorder.enableBackground()}
            onRevokeConsent={() => void recorder.revokeConsent()}
            onOpenPhoneSettings={() => void openPhoneSettings()}
            onSignOut={isProduction ? () => void safeSignOut() : undefined}
            onDeleteAccount={accountDeletion ? () => setDeleting(true) : undefined}
            onSwitchToRepairer={view.isDemo ? switchToRepairer : undefined}
          />
        )}
      </View>
      <BottomNavigation activeTab={activeTab} onChange={setActiveTab} />
    </SafeAreaView>
  );
}

function ProductLoading({ label = '내 정보를 준비하고 있어요…' }: { label?: string }) {
  return <SafeAreaView style={styles.fallback}><ActivityIndicator color={colors.primary} /><Text style={styles.fallbackText}>{label}</Text></SafeAreaView>;
}

function ProductError({ onRetry, onDeleteAccount, onSignOut, message }: { onRetry: () => void; onDeleteAccount?: () => void; onSignOut?: () => void; message?: string | null }) {
  return <SafeAreaView style={styles.fallback}><Text accessibilityRole="header" style={styles.fallbackTitle}>잠시 문제가 생겼어요</Text><Text style={styles.fallbackText}>{message ?? '정보를 불러오지 못했어요. 다시 시도해 주세요.'}</Text><Text accessibilityRole="button" onPress={onRetry} style={styles.retry}>다시 시도</Text>{onSignOut ? <Text accessibilityRole="button" onPress={onSignOut} style={styles.retry}>다른 계정으로 로그인</Text> : null}{onDeleteAccount ? <Text accessibilityRole="button" onPress={onDeleteAccount} style={styles.retry}>회원 탈퇴 · 탈퇴 상태 확인</Text> : null}</SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  body: { flex: 1 },
  fallback: { alignItems: 'center', backgroundColor: colors.canvas, flex: 1, justifyContent: 'center', padding: 24 },
  fallbackTitle: { color: colors.ink, fontSize: 23, fontWeight: '800' },
  fallbackText: { color: colors.muted, fontSize: 15, marginTop: 10, textAlign: 'center' },
  retry: { color: colors.primary, fontSize: 16, fontWeight: '800', marginTop: 22, padding: 12 },
});
