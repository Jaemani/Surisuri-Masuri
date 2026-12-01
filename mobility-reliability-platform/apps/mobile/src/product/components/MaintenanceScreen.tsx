import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { maintenanceParts, maintenancePriorities, maintenanceState, maintenanceTips, validMaintenance, type MaintenanceComponent, type MaintenanceSnapshot, type UsePattern } from '../maintenance';
import type { DeviceSummary } from '../types';
import type { RepairCategory } from '../repairIntake';
import { Card, colors, ProductButton, ProductIcon, SectionHeading, StatusPill, Text } from './ProductUi';
import { MobilityPredictionDemo } from './MobilityPredictionDemo';

const patterns: Array<{ value: UsePattern; label: string }> = [
  { value: 'unspecified', label: '선택 안 함' }, { value: 'frequent', label: '자주 외출해요' },
  { value: 'occasional', label: '가끔 이용해요' }, { value: 'stored', label: '오래 쉬었어요' },
];
const shortDate = (value: string) => new Date(value).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

export function MaintenanceScreen({ device, onOpenRepairs, loadMaintenance }: {
  device: DeviceSummary; onOpenRepairs(category: RepairCategory): void; loadMaintenance?: () => Promise<MaintenanceSnapshot>;
}) {
  const [snapshot, setSnapshot] = useState(device.maintenance);
  const loader = useRef(loadMaintenance), mounted = useRef(true);
  const initialPart = [...(snapshot?.parts ?? [])].sort((a, b) => b.historyCount - a.historyCount)[0]?.component ?? 'wheel_tire';
  const [selected, setSelected] = useState<MaintenanceComponent>(initialPart);
  const [pattern, setPattern] = useState<UsePattern>('unspecified');
  const [wet, setWet] = useState(false), [issue, setIssue] = useState(false);
  const [checked, setChecked] = useState<string[]>([]), [details, setDetails] = useState(false);
  const [refreshing, setRefreshing] = useState(Boolean(loadMaintenance)), [error, setError] = useState<string | null>(null);
  const item = maintenanceParts.find((part) => part.code === selected)!;
  const history = snapshot?.parts.find((part) => part.component === selected);
  const now = new Date(), status = maintenanceState(history, now.getTime(), issue);
  const tips = maintenanceTips(now.getMonth() + 1, pattern, wet);
  const priorities = maintenancePriorities(snapshot);
  const refresh = async () => {
    setRefreshing(true); setError(null);
    try {
      const next = loader.current ? await loader.current() : device.maintenance;
      if (!next || !validMaintenance(next, device.id)) throw new Error('INVALID_MAINTENANCE');
      if (mounted.current) setSnapshot(next);
    } catch { if (mounted.current) setError('정보를 새로 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'); }
    finally { if (mounted.current) setRefreshing(false); }
  };
  useEffect(() => { mounted.current = true; if (loader.current) void refresh(); return () => { mounted.current = false; }; }, []);
  const openSource = async (url: string) => {
    try { await Linking.openURL(url); } catch { setError('안내 페이지를 열지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  };
  return <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>내 기기 관리</Text>
    <Text accessibilityRole="header" style={styles.title}>점검·관리</Text>
    <Text style={styles.description}>{device.name} · {device.registrationNumber}</Text>
    {refreshing ? <Text accessibilityRole="alert" style={styles.caption}>수리 이력을 불러오는 중이에요…</Text> : null}
    <Card style={styles.intro}>
      <ProductIcon name="shield-check-outline" size={28} />
      <Text accessibilityRole="header" style={styles.cardTitle}>수리 이력으로 미리 살펴보세요</Text>
      <Text style={styles.body}>확인할 부위와 관리 방법을 안내해요. 현재 이상이 느껴지면 통계와 관계없이 점검을 요청하세요.</Text>
    </Card>

    {snapshot?.mobilityDemo === true ? <MobilityPredictionDemo onOpenRepairs={onOpenRepairs} /> : null}
    <SectionHeading title="먼저 살펴볼 부위" />
    <Text style={styles.description}>내 수리 횟수가 많은 순서예요. 고장 위험 순위나 교체 예정일은 아니에요.</Text>
    {priorities.map((part) => <Pressable key={part.code} accessibilityRole="button" accessibilityLabel={`${part.label} 점검 안내 보기`} onPress={() => { setSelected(part.code); setIssue(false); setDetails(false); }} style={styles.priority}>
      <View style={styles.priorityText}><Text style={styles.cardTitle}>{part.label}</Text><Text style={styles.caption}>{part.reason}</Text>{selected === part.code ? <Text style={styles.link}>아래에 점검 안내가 열려 있어요</Text> : null}</View>
      <ProductIcon name="chevron-right" />
    </Pressable>)}
    <SectionHeading title="어느 부위를 확인할까요?" />
    <View accessibilityRole="radiogroup" accessibilityLabel="점검 부위" style={styles.chips}>
      {maintenanceParts.map((part) => <Pressable key={part.code} accessibilityRole="radio" accessibilityLabel={part.label} aria-checked={selected === part.code} accessibilityState={{ checked: selected === part.code }} onPress={() => { setSelected(part.code); setIssue(false); setDetails(false); }} style={[styles.chip, selected === part.code && styles.chipSelected]}><Text style={[styles.chipText, selected === part.code && styles.selectedText]}>{part.label}</Text></Pressable>)}
    </View>
    <Card style={styles.section}>
      <StatusPill label={status === 'reported_issue' ? '현재 이상 확인' : status === 'old_history' ? '최근 상태 확인 필요' : status === 'personal_history' ? '내 수리 이력' : status === 'aggregate' ? '기관 기록 참고' : '기록 부족'} tone={issue ? 'orange' : 'primary'} />
      <Text accessibilityRole="header" style={styles.cardTitle}>{item.label} 점검 안내</Text>
      {issue ? <Text accessibilityRole="alert" style={styles.warning}>이상이 느껴지면 사용을 멈추고 수리 담당자에게 문의하세요. 아래 버튼에서 선택한 부위로 요청을 이어갈 수 있어요.</Text> : null}
      {history && history.historyCount > 0 ? <>
        <Text style={styles.body}>이 부위의 수리 이력이 {history.historyCount}건 있어요.</Text>
        {history.lastRepairAt ? <Text style={styles.caption}>마지막 수리 · {shortDate(history.lastRepairAt)}</Text> : null}
        {status === 'old_history' ? <Text style={styles.warning}>마지막 기록 이후 상태는 확인되지 않았어요. 기록이 오래됐다는 이유만으로 고장을 판단하지 않아요.</Text> : null}
        {history.includesLegacyHistory ? <Text style={styles.caption}>이전 시스템에서 옮긴 기록을 포함해요.</Text> : null}
      </> : <Text style={styles.body}>{snapshot ? '이 부위의 개인 수리 기록이 아직 부족해요.' : '수리 이력 분석을 아직 불러오지 못했어요.'} 아래 점검 항목은 바로 확인할 수 있어요.</Text>}
      {history?.medianDays != null ? <View style={styles.reference}>
        <Text style={styles.eyebrow}>소속 기관의 과거 기록</Text>
        <Text style={styles.value}>약 {Math.round(history.medianDays)}일</Text>
        <Text style={styles.body}>같은 부위의 재수리가 기록된 사례의 중간 간격이에요.</Text>
        <Text style={styles.caption}>{history.referenceDevices}대 · 반복 수리 {history.referencePairs}쌍{history.rangeDays ? ` · 가운데 50% ${Math.round(history.rangeDays[0])}~${Math.round(history.rangeDays[1])}일` : ''}</Text>
        <Text style={styles.caption}>고장 예정일이나 권장 교체 주기가 아니에요.</Text>
      </View> : <Text style={styles.caption}>비교할 반복 수리 기록이 충분하지 않아 시기 계산은 보류해요.</Text>}
      <Pressable accessibilityRole="button" aria-expanded={details} accessibilityState={{ expanded: details }} onPress={() => setDetails(!details)} style={styles.linkButton}><Text style={styles.link}>{details ? '계산 근거 닫기' : '계산 근거 보기'}</Text></Pressable>
      {details ? <View style={styles.reference}>
        {history?.regressionDays != null ? <><Text style={styles.cardTitle}>내 이력의 회귀 참고값 · 약 {Math.round(history.regressionDays)}일</Text><Text style={styles.body}>부위·과거 수리 횟수·직전 간격으로 계산한 재수리 간격의 참고값이에요. 단순 통계보다 정확하다고 검증된 값은 아니며 남은 사용 일수를 뜻하지 않아요.</Text></> : <Text style={styles.body}>개인 회귀 추정에 필요한 기록이 부족하거나 비교 범위를 벗어나 수치를 표시하지 않아요.</Text>}
        {snapshot?.dataThrough ? <Text style={styles.caption}>기관 기록의 마지막 날짜 · {shortDate(snapshot.dataThrough)}</Text> : null}
        {snapshot ? <Text style={styles.caption}>정보 확인 · {shortDate(snapshot.asOf)}</Text> : null}
        {snapshot?.referenceStatus === 'limited' ? <Text style={styles.caption}>기관 기록 범위를 모두 확인하지 못해 비교 통계를 표시하지 않아요.</Text> : null}
        {snapshot?.referenceStatus === 'unavailable' ? <Text style={styles.caption}>기관 비교 통계를 불러오지 못했어요. 다시 불러오기를 눌러주세요.</Text> : null}
        <Text style={styles.caption}>수리가 기록되지 않은 기간을 정상 사용으로 간주하지 않아요. 계절이나 GPS로 고장 확률을 계산하지 않아요.</Text>
      </View> : null}
    </Card>

    <SectionHeading title="사용 전 확인해 보세요" />
    <Card style={styles.section}>
      {item.checks.map((text, index) => { const key = `${selected}:${index}`, isChecked = checked.includes(key); return <Pressable key={key} accessibilityRole="checkbox" accessibilityLabel={text} aria-checked={isChecked} accessibilityState={{ checked: isChecked }} onPress={() => setChecked(isChecked ? checked.filter((value) => value !== key) : [...checked, key])} style={styles.check}><ProductIcon name={isChecked ? 'checkbox-marked-outline' : 'checkbox-blank-outline'} /><Text style={styles.checkText}>{text}</Text></Pressable>; })}
      <Text style={styles.caption}>확인은 이 화면에서만 표시돼요. 안전 판정이나 점검 기록으로 저장되지 않아요.</Text>
      <Pressable accessibilityRole="checkbox" accessibilityLabel="지금 이 부위에 이상이 느껴져요" aria-checked={issue} accessibilityState={{ checked: issue }} onPress={() => setIssue(!issue)} style={[styles.check, styles.issue]}><ProductIcon name={issue ? 'checkbox-marked-outline' : 'checkbox-blank-outline'} color={colors.warning} /><Text style={styles.checkText}>지금 이 부위에 이상이 느껴져요</Text></Pressable>
      <ProductButton label={`${item.label} 점검·수리 요청`} onPress={() => onOpenRepairs(item.category)} icon="wrench-outline" />
    </Card>

    <SectionHeading title="내 사용 방식에 맞는 관리 팁" />
    <Text style={styles.description}>선택하면 안내가 달라져요. 응답은 저장·전송하지 않아요.</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="사용 방식" style={styles.chips}>{patterns.map((entry) => <Pressable key={entry.value} accessibilityRole="radio" accessibilityLabel={entry.label} aria-checked={pattern === entry.value} accessibilityState={{ checked: pattern === entry.value }} onPress={() => setPattern(entry.value)} style={[styles.chip, pattern === entry.value && styles.chipSelected]}><Text style={[styles.chipText, pattern === entry.value && styles.selectedText]}>{entry.label}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="checkbox" accessibilityLabel="최근 비를 맞았어요" aria-checked={wet} accessibilityState={{ checked: wet }} onPress={() => setWet(!wet)} style={styles.check}><ProductIcon name={wet ? 'checkbox-marked-outline' : 'checkbox-blank-outline'} /><Text style={styles.checkText}>최근 비를 맞았어요</Text></Pressable>
    {tips.map((tip) => <Card key={tip.title} style={styles.tip}><Text accessibilityRole="header" style={styles.cardTitle}>{tip.title}</Text><Text style={styles.body}>{tip.body}</Text></Card>)}
    <Text style={styles.caption}>{now.getMonth() + 1}월 기준 일반 계절 안내예요. 현재 위치·날씨를 조회하지 않으며, 정확한 충전·공기압·보관 방법은 내 기기의 설명서를 우선하세요.</Text>
    <View style={styles.sources}>
      <Pressable accessibilityRole="link" onPress={() => void openSource('https://hub.permobil.com/fr-ch/faq')} style={styles.linkButton}><Text style={styles.link}>날씨·배터리 관리 출처</Text></Pressable>
      <Pressable accessibilityRole="link" onPress={() => void openSource('https://quickie.sunrisemedical.eu/batteries/')} style={styles.linkButton}><Text style={styles.link}>기종별 충전 지침 출처</Text></Pressable>
    </View>
    {error ? <Text accessibilityRole="alert" style={styles.warning}>{error}</Text> : null}
    <ProductButton label={refreshing ? '정보 확인 중…' : '점검 정보 다시 불러오기'} onPress={() => void refresh()} disabled={refreshing} variant="secondary" />
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36, maxWidth: 720, width: '100%', alignSelf: 'center' },
  eyebrow: { color: colors.primaryPressed, fontSize: 13, fontWeight: '700', lineHeight: 20 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '800', marginTop: 4 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 22, marginTop: 6, marginBottom: 14 },
  intro: { marginTop: 8, marginBottom: 24, backgroundColor: colors.primarySoft },
  cardTitle: { color: colors.ink, fontSize: 18, lineHeight: 27, fontWeight: '800', marginTop: 8 },
  body: { color: colors.ink, fontSize: 15, lineHeight: 24, marginTop: 8 },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 21, marginTop: 8 },
  value: { color: colors.primaryPressed, fontSize: 28, fontWeight: '800', marginTop: 4 },
  section: { marginBottom: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 16, minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  chipSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  selectedText: { color: colors.primaryPressed },
  reference: { backgroundColor: colors.canvas, padding: 14, borderRadius: 14, marginTop: 14 },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingVertical: 10 },
  link: { color: colors.primaryPressed, fontWeight: '700', fontSize: 14 },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 48, paddingVertical: 12 },
  checkText: { color: colors.ink, flex: 1, fontSize: 15, lineHeight: 24 },
  issue: { marginTop: 12, marginBottom: 12, borderTopWidth: 1, borderTopColor: colors.border },
  warning: { color: colors.warning, backgroundColor: colors.warningSoft, fontSize: 14, lineHeight: 23, padding: 12, borderRadius: 12, marginVertical: 10 },
  tip: { marginBottom: 12 }, sources: { marginVertical: 12 },
  priority: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, marginBottom: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  priorityText: { flex: 1, minWidth: 0 },
});
