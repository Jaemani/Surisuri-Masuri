import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Pressable, StyleSheet, View } from 'react-native';
import { parseDeviceQrValue } from '../deviceCode';
import { colors, Text } from './ProductUi';

/** Decode locally, including Safari, without a third-party WASM/CDN request. */
export function DeviceCodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const starting = useRef(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stop = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    const hide = () => {
      if (document.hidden) { stop(); setActive(false); }
    };
    document.addEventListener('visibilitychange', hide);
    return () => { mounted.current = false; stop(); document.removeEventListener('visibilitychange', hide); };
  }, []);
  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unavailable');
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (!mounted.current || document.hidden) { next.getTracks().forEach((track) => track.stop()); return; }
      stop();
      stream.current = next;
      if (video.current) {
        video.current.srcObject = next;
        await video.current.play();
      }
      if (mounted.current) setActive(true);
    } catch {
      stop();
      if (mounted.current) { setActive(false); setError('카메라를 사용할 수 없어요. 브라우저 권한을 확인하거나 기기 코드를 직접 입력해 주세요.'); }
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  useEffect(() => {
    if (!active) return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let done = false;
    const timer = window.setInterval(() => {
      const element = video.current;
      if (done || !element || !context || element.readyState < 2 || !element.videoWidth) return;
      const scale = Math.min(1, 640 / element.videoWidth);
      canvas.width = Math.round(element.videoWidth * scale);
      canvas.height = Math.round(element.videoHeight * scale);
      context.drawImage(element, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' });
      if (!result) return;
      const code = parseDeviceQrValue(result.data);
      if (!code) { setError('기기에 붙은 공개코드 QR을 읽어 주세요. 체험 화면 링크는 기기 코드가 아닙니다.'); return; }
      done = true;
      stop();
      onCode(code);
      onClose();
    }, 200);
    return () => window.clearInterval(timer);
  }, [active, onCode, onClose]);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>기기 QR 확인</Text>
    <Text style={styles.copy}>카메라 영상은 이 기기 안에서만 처리하며 저장하거나 전송하지 않습니다.</Text>
    <video ref={video} muted playsInline aria-label="기기 QR 스캐너" style={{ display: active ? 'block' : 'none', width: '100%', height: 240, objectFit: 'cover', borderRadius: 12, marginTop: 12 }} />
    {error ? <Text accessibilityRole="alert" style={styles.copy}>{error}</Text> : null}
    {!active ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void start()} style={styles.primary}><Text style={styles.primaryText}>{busy ? '카메라 연결 중…' : '카메라 권한 요청'}</Text></Pressable> : null}
    <Pressable accessibilityRole="button" onPress={() => { stop(); onClose(); }} style={styles.close}><Text style={styles.closeText}>수동 입력으로 돌아가기</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 16, borderWidth: 1, marginTop: 12, padding: 16 },
  title: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 7 },
  primary: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: 13, justifyContent: 'center', marginTop: 14, minHeight: 48 },
  primaryText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
  close: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  closeText: { color: colors.primaryPressed, fontSize: 14, fontWeight: '800' },
});
