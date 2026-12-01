import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ServiceHelp } from './ServiceHelp';

import { colors, Text } from './ProductUi';
import type { FirebaseRuntimePhase } from '../firebaseRuntime.types';

type Props = {
  phase: FirebaseRuntimePhase;
  error: string | null;
  onSendCode(phoneNumber: string, phoneAuthConsent: boolean): Promise<void>;
  onConfirmCode(code: string): Promise<void>;
  onReset(): void;
};

export function FirebaseSignInScreen({ phase, error, onSendCode, onConfirmCode, onReset }: Props) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [phoneAuthConsent, setPhoneAuthConsent] = useState(false);
  const awaitingCode = phase === 'verification_sent';
  const busy = phase === 'checking';
  const submitDisabled = busy || (awaitingCode ? verificationCode.length !== 6 : phoneNumber.trim().length < 10 || !phoneAuthConsent);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.mark}><Image source={require('../../../assets/service-symbol-transparent.png')} accessibilityLabel="수리수리마수리 로고" resizeMode="contain" style={{ width: 48, height: 48 }} /></View>
          <Text accessibilityRole="header" style={styles.title}>수리수리마수리</Text>
          <Text style={styles.subtitle}>성동구 복지관에 등록된 휴대폰 번호로 로그인해 주세요.</Text>

          <View style={styles.card}>
            <Text style={styles.label}>{awaitingCode ? '문자로 받은 인증번호' : '휴대폰 번호'}</Text>
            {awaitingCode ? (
              <TextInput
                accessibilityLabel="문자 인증번호"
                autoComplete="sms-otp"
                editable={!busy}
                keyboardType="number-pad"
                maxLength={6}
                onChangeText={(value) => setVerificationCode(value.replace(/\D/g, ''))}
                placeholder="6자리 인증번호"
                placeholderTextColor={colors.faint}
                style={styles.input}
                textContentType="oneTimeCode"
                value={verificationCode}
              />
            ) : (
              <TextInput
                accessibilityLabel="휴대폰 번호"
                autoComplete="tel"
                editable={!busy}
                keyboardType="phone-pad"
                onChangeText={(value) => { setPhoneNumber(value); setPhoneAuthConsent(false); }}
                placeholder="010-1234-5678"
                placeholderTextColor={colors.faint}
                style={styles.input}
                textContentType="telephoneNumber"
                value={phoneNumber}
              />
            )}

            {!awaitingCode ? <View style={styles.consentNotice}>
              <Text style={styles.consentCopy}>전화번호 인증에는 Google Firebase를 사용합니다. 입력한 전화번호는 Google의 미국 서버로 전송·보관되며, Firebase를 포함한 Google 서비스의 스팸·악용 방지에도 사용됩니다.</Text>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="전화번호 전송·보관 및 스팸·악용 방지 이용에 동의"
                accessibilityState={{ checked: phoneAuthConsent, disabled: busy }}
                disabled={busy}
                onPress={() => setPhoneAuthConsent((value) => !value)}
                style={styles.consentChoice}
              >
                <Text accessible={false} style={styles.consentMark}>{phoneAuthConsent ? '☑' : '☐'}</Text>
                <Text style={styles.consentLabel}>위 내용을 확인하고 동의합니다.</Text>
              </Pressable>
              <Text style={styles.consentCopy}>동의하지 않으면 문자 인증을 요청하지 않습니다. 자세한 내용은 아래 개인정보 처리방침에서 확인할 수 있습니다.</Text>
            </View> : null}

            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            <Pressable
              accessibilityRole="button"
              disabled={submitDisabled}
              onPress={() => {
                if (submitDisabled) return;
                if (awaitingCode) void onConfirmCode(verificationCode);
                else void onSendCode(phoneNumber, phoneAuthConsent);
              }}
              style={({ pressed }) => [styles.primaryButton, submitDisabled && styles.disabled, pressed && styles.pressed]}
            >
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : null}
              <Text style={styles.primaryButtonText}>{busy ? '확인 중…' : awaitingCode ? '인증하고 로그인' : '인증번호 받기'}</Text>
            </Pressable>

            {awaitingCode ? (
              <Pressable accessibilityRole="button" onPress={() => { setPhoneAuthConsent(false); setVerificationCode(''); onReset(); }} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>휴대폰 번호 다시 입력</Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.notice}>등록되지 않은 번호는 기관 담당자에게 계정 연결을 요청해 주세요.</Text>
          <ServiceHelp />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.canvas, flex: 1 },
  keyboardView: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 },
  mark: { alignItems: 'center', alignSelf: 'center', backgroundColor: colors.primarySoft, borderRadius: 24, height: 72, justifyContent: 'center', marginBottom: 20, width: 72 },
  title: { color: colors.ink, fontSize: 31, fontWeight: '900', letterSpacing: -0.8, textAlign: 'center' },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24, marginBottom: 28, marginTop: 10, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, padding: 22 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  input: { backgroundColor: colors.canvas, borderColor: colors.border, borderRadius: 14, borderWidth: 1, color: colors.ink, fontSize: 18, minHeight: 56, paddingHorizontal: 16 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, marginTop: 10 },
  consentNotice: { marginTop: 16 },
  consentCopy: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  consentChoice: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 56, paddingVertical: 8 },
  consentMark: { color: colors.primaryPressed, fontSize: 26 },
  consentLabel: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '700', lineHeight: 22 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: 14, flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 16, minHeight: 56, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.onPrimary, fontSize: 17, fontWeight: '900' },
  secondaryButton: { alignItems: 'center', justifyContent: 'center', marginTop: 10, minHeight: 48 },
  secondaryButtonText: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  notice: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 20, textAlign: 'center' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
