import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { serviceLinks } from '../serviceLinks';
import { colors, Text } from './ProductUi';

export function ServiceHelp() {
  const [expanded, setExpanded] = useState(false);
  const links = serviceLinks();
  const open = async (url: string) => {
    try { await Linking.openURL(url); }
    catch { Alert.alert('페이지를 열지 못했어요', '인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); }
  };
  return <View style={styles.container}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.button}>
      <Text style={styles.label}>{expanded ? '도움말 닫기' : '도움말 보기'}</Text>
    </Pressable>
    {expanded ? <View style={styles.answers}>
      <Text accessibilityRole="header" style={styles.question}>로그인이 안 돼요</Text>
      <Text style={styles.answer}>기관에 등록한 휴대폰 번호인지 확인해 주세요. 번호를 변경했거나 소속 정보가 없으면 소속 기관 담당자에게 계정 연결을 요청해 주세요.</Text>
      <Text accessibilityRole="header" style={styles.question}>위치 권한이 꼭 필요한가요?</Text>
      <Text style={styles.answer}>위치 권한은 이동 기록에 사용합니다. 수리 요청과 수리 이력 확인에는 위치 권한이 필요하지 않습니다.</Text>
      <Text accessibilityRole="header" style={styles.question}>QR 카메라를 사용할 수 없어요</Text>
      <Text style={styles.answer}>기기에 표시된 공개코드를 직접 입력해도 기기를 확인할 수 있습니다.</Text>
      <Text accessibilityRole="header" style={styles.question}>수리 요청에 무엇을 적나요?</Text>
      <Text style={styles.answer}>문제 부위와 증상을 적어 주세요. 전화번호·주소·건강정보는 증상란에 입력하지 마세요.</Text>
    </View> : null}
    {links.support ? <Pressable accessibilityRole="link" onPress={() => void open(links.support!)} style={styles.button}><Text style={styles.label}>문의하기</Text></Pressable> : null}
    {links.privacy ? <Pressable accessibilityRole="link" onPress={() => void open(links.privacy!)} style={styles.button}><Text style={styles.label}>개인정보 처리방침</Text></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { marginVertical: 12 },
  button: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 8, justifyContent: 'center' },
  label: { color: colors.primaryPressed, fontSize: 16, fontWeight: '700' },
  answers: { padding: 16, borderRadius: 14, backgroundColor: colors.surface },
  question: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 10 },
  answer: { color: colors.muted, fontSize: 14, lineHeight: 22, marginTop: 6, marginBottom: 12 },
});
