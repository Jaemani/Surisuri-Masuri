import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { mobilityDemoScenario } from '../../../../../packages/domain-workflows/src/mobility-demo.js';
import { Card, colors, ProductButton, SectionHeading, Text } from './ProductUi';
import type { RepairCategory } from '../repairIntake';

const choices = [{ key: 'usual', label: '평소 이용' }, { key: 'increased', label: '이동량 증가' }, { key: 'after_repair', label: '수리 후' }] as const;
const labels: Record<string, { name: string; category: RepairCategory; tip: string }> = {
  wheel_tire: { name: '타이어·바퀴', category: '바퀴·타이어', tip: '외출 전 갈라짐·마모와 평소와 다른 흔들림을 확인하세요.' },
  brakes: { name: '제동장치', category: '브레이크', tip: '멈추기 어렵거나 밀림이 느껴지면 사용을 멈추고 담당자에게 문의하세요.' },
  battery: { name: '배터리', category: '배터리·충전', tip: '출발 전 충전 상태를 확인하고 충전·보관은 기기 설명서를 따라주세요.' },
};
export function MobilityPredictionDemo({ onOpenRepairs }: { onOpenRepairs(category: RepairCategory): void }) {
  const [scenario, setScenario] = useState<typeof choices[number]['key']>('usual');
  const [evidence, setEvidence] = useState(false);
  const data = mobilityDemoScenario(scenario);
  const previous = mobilityDemoScenario(scenario === 'after_repair' ? 'increased' : 'usual');
  const blocks = Array.from({ length: 5 }, (_, index) => data.trips.slice(index * 6, index * 6 + 6).reduce((sum, trip) => sum + trip.km, 0));
  return <View testID="mobility-prediction-demo" style={styles.section}>
    <SectionHeading title="이동량 기반 점검 예측" />
    <Text style={styles.caption}>예시 데이터로 보는 기능 · 실제 GPS 측정값이나 고장 확률이 아닙니다.</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="이동량 예측 시나리오" style={styles.choices}>
      {choices.map((choice) => <Pressable key={choice.key} accessibilityRole="radio" accessibilityLabel={choice.label} accessibilityState={{ checked: scenario === choice.key }} aria-checked={scenario === choice.key} onPress={() => setScenario(choice.key)} style={[styles.choice, scenario === choice.key && styles.active]}><Text style={styles.body}>{choice.label}</Text></Pressable>)}
    </View>
    <Card><Text style={styles.caption}>김정자 · MR-2208 기기 관리 예시</Text><Text style={styles.title}>최근 30일 {data.km30}km · {data.activeDays}일 이용</Text>
      <Text style={styles.body}>평소 60km{scenario !== 'usual' ? ' → 180km (3배)' : ''} · 2026년 11월 5일 기준</Text>
      <Text style={styles.caption}>이동량과 마지막 수리 후 경과일, 부위별 수리 횟수를 함께 계산합니다.</Text>
      {scenario === 'after_repair' ? <Text style={styles.body}>3일 전 타이어·브레이크를 수리한 조건입니다. 배터리 기록은 바꾸지 않습니다.</Text> : null}
      <Text style={styles.caption}>이동 기록 추이 · 6일 단위</Text>
      <View style={styles.chart}>{blocks.map((km, index) => <View key={index} style={styles.barColumn}><Text style={styles.caption}>{km}km</Text><View style={[styles.bar, { height: Math.max(4, km / 40 * 55) }]} /><Text style={styles.caption}>{index * 6 + 1}~{index * 6 + 6}일</Text></View>)}</View>
    </Card>
    {data.parts.map((part) => <Card key={part.part} style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{labels[part.part]!.name} · {part.action === 'consult' ? '점검 상담 안내' : part.action === 'check' ? '자가점검 안내' : '기본 관리 안내'}</Text>
      <Text style={styles.body}>모형의 30일 내 수리 발생 추정 · {(part.probability * 100).toFixed(1)}%</Text>
      <Text style={styles.caption}>마지막 수리 {part.daysSinceRepair}일 전 · 이전 수리 {part.priorRepairs}건</Text>
      <Text style={styles.explanation}>{scenario === 'usual' ? '평소 이동량과 이 부위의 수리 이력을 함께 반영했어요.' : scenario === 'increased' ? `수리 이력은 동일해요. 이동량 증가를 반영해 평소 대비 ${((part.probability - previous.parts.find((p) => p.part === part.part)!.probability) * 100).toFixed(1)}%p 달라졌어요.` : part.part === 'battery' ? '배터리는 수리하지 않았으므로 이전 조건의 결과가 유지돼요.' : `이동량은 그대로예요. 최근 수리를 반영해 수리 전보다 ${((previous.parts.find((p) => p.part === part.part)!.probability - part.probability) * 100).toFixed(1)}%p 낮아졌어요.`}</Text>
      <Text style={styles.body}>{labels[part.part]!.tip}</Text>
      <ProductButton label={`${labels[part.part]!.name} 상담 요청`} variant="secondary" onPress={() => onOpenRepairs(labels[part.part]!.category)} />
    </Card>)}
    <ProductButton label={evidence ? '예측 근거 닫기' : '이동·수리 데이터 보기'} variant="secondary" onPress={() => setEvidence(!evidence)} />
    {evidence ? <Card style={styles.card}>
      <Text style={styles.title}>계산 입력과 한계</Text>
      <Text style={styles.body}>일별 이동 기록 30개 중 이용일 {data.activeDays}일을 합산했습니다. 주행 경로나 원본 좌표는 사용하지 않습니다.</Text>
      {Array.from({ length: 5 }, (_, week) => <Text key={week} style={styles.caption}>{week * 6 + 1}~{week * 6 + 6}일차 · {data.trips.slice(week * 6, week * 6 + 6).reduce((sum, trip) => sum + trip.km, 0)}km</Text>)}
      {data.parts.map((part) => <Text key={part.part} style={styles.caption}>{labels[part.part]!.name} 수리일: {part.repairs.map((repair) => repair.date.slice(0, 10)).join(', ')}</Text>)}
      <Text style={styles.caption}>mock 120대의 일별 이동·부위별 수리 기록에서 만든 관측 2,160건 중 96대 학습·24대 평가. 관측 시점 이후 30일의 수리 발생을 표적으로 사용하며 미래 수리일은 입력에 포함하지 않습니다. 실제 사용자 예측 성능은 검증되지 않았습니다. 20%·40% 안내 구간 역시 시연 설정이며 안전 기준이 아닙니다.</Text>
    </Card> : null}
    <Text style={styles.caption}>수치가 낮거나 수리 직후라도 안전을 보장하지 않습니다. 현재 이상이 있다면 수치와 관계없이 사용을 멈추고 점검을 요청하세요.</Text>
  </View>;
}
const styles = StyleSheet.create({
  section: { marginBottom: 24 }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  choice: { minHeight: 48, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border }, active: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  title: { fontSize: 17, lineHeight: 26, fontWeight: '700', color: colors.ink }, body: { fontSize: 15, lineHeight: 24, color: colors.ink, marginVertical: 6 },
  caption: { fontSize: 13, lineHeight: 21, color: colors.muted, marginVertical: 6 }, card: { marginVertical: 10 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 }, barColumn: { flex: 1, minWidth: 0, alignItems: 'center' }, bar: { width: '70%', backgroundColor: colors.primary, borderRadius: 5 },
  explanation: { color: colors.primaryPressed, backgroundColor: colors.primarySoft, padding: 12, borderRadius: 10, fontSize: 14, lineHeight: 23, marginVertical: 8 },
});
