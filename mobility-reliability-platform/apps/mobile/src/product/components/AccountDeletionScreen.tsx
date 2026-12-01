import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';
import { colors, Text } from './ProductUi';
import type { AccountDeletionApi, AccountDeletionStatus } from '../accountDeletion';
import { eraseWithdrawalLocalData } from '../withdrawalLocalPrivacy';

export function AccountDeletionScreen({ api, onBack, beforeRequest, onSignOut }: {
  api: AccountDeletionApi; onBack(): void; beforeRequest(): Promise<void>; onSignOut(): Promise<void>;
}) {
  const [status, setStatus] = useState<AccountDeletionStatus | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  async function perform(action: 'status' | 'request' | 'cancel') {
    setBusy(true); setError(null);
    try {
      if (action === 'request') await beforeRequest();
      const next = await api[action]();
      setStatus(next);
      if (action === 'request') await eraseWithdrawalLocalData();
      setConfirmed(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '요청을 처리하지 못했습니다.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { void perform('status'); }, [api]);
  const pending = status && status.state !== 'cancelled';
  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={styles.content}>
    <Text accessibilityRole="header" style={styles.title}>회원 탈퇴</Text>
    {pending ? <View style={styles.card}>
      <Text style={styles.heading}>{status.state === 'completed' ? '계정 삭제 완료' : '탈퇴 요청이 접수되었습니다'}</Text>
      <Text style={styles.copy}>삭제 예정: {new Date(status.dueAt).toLocaleString('ko-KR')}</Text>
      <Text style={styles.copy}>탈퇴 요청 중에는 서비스 이용과 위치 수집이 중지됩니다. 7일의 취소 기간이 지난 뒤 계정과 개인정보가 자동 삭제됩니다.</Text>
      {status.state === 'failed' ? <Text style={styles.copy}>삭제 처리가 지연되고 있습니다. 서버에서 자동으로 다시 처리하며, 아직 삭제 완료된 상태는 아닙니다.</Text> : null}
      {status.state === 'pending' && Date.now() < Date.parse(status.dueAt) ? <Action title="탈퇴 요청 취소" disabled={busy} onPress={() => void perform('cancel')} /> : null}
    </View> : <View style={styles.card}>
      <Text style={styles.heading}>요청 후 7일 뒤 자동으로 삭제합니다</Text>
      <Text style={styles.copy}>전화번호와 이동 위치 기록 등 개인정보, 로그인 계정이 삭제됩니다. 기관에서 관리하는 다른 이용자의 기록과 보장구는 삭제되지 않습니다.</Text>
      <Text style={styles.copy}>분쟁 대응에 필요한 최소 수리 기록은 7일의 취소 기간이 끝나는 탈퇴 효력 발생일부터 3개월간 분리 보관한 뒤 삭제합니다. 이름·연락처·위치·자유 입력 증상은 이 보관 대상에 포함하지 않습니다.</Text>
      <Text style={styles.copy}>삭제 예정일 전에는 취소할 수 있습니다. 본인 확인을 위해 최근 5분 이내의 휴대폰 인증이 필요합니다.</Text>
      <Text style={styles.copy}>탈퇴 요청이 접수되면 이 휴대폰에 남은 이동 기록은 즉시 삭제됩니다. 요청을 취소해도 휴대폰의 기록은 복구되지 않습니다.</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }} onPress={() => setConfirmed(!confirmed)} style={styles.check}><Text style={styles.copy}>{confirmed ? '☑' : '☐'} 삭제 내용과 취소 기간을 확인했습니다.</Text></Pressable>
      <Action title="7일 후 자동 삭제 요청" disabled={busy || !confirmed} onPress={() => void perform('request')} />
    </View>}
    {busy ? <ActivityIndicator accessibilityLabel="탈퇴 상태 확인 중" color={colors.primary} /> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <Action title="상태 다시 확인" disabled={busy} onPress={() => void perform('status')} />
    <Action title="로그아웃 · 다시 인증" disabled={busy} onPress={() => void onSignOut()} />
    {!pending ? <Action title="돌아가기" disabled={busy} onPress={onBack} /> : null}
  </ScrollView></SafeAreaView>;
}

function Action({ title, onPress, disabled }: { title: string; onPress(): void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button, disabled && styles.disabled]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas }, content: { padding: 24, gap: 16 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink }, heading: { fontSize: 19, fontWeight: '700', color: colors.ink },
  card: { padding: 20, gap: 12, borderRadius: 18, backgroundColor: colors.surface },
  copy: { fontSize: 16, lineHeight: 25, color: colors.ink }, check: { paddingVertical: 12 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: 12, backgroundColor: colors.primary },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' }, disabled: { opacity: 0.45 },
  error: { color: colors.danger, fontSize: 16, lineHeight: 24 },
});
