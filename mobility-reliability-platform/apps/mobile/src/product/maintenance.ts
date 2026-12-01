import type { RepairCategory } from './repairIntake';

export const maintenanceParts = [
  { code: 'wheel_tire', label: '타이어·바퀴', category: '바퀴·타이어', checks: ['타이어에 갈라짐이나 심한 마모가 있는지 살펴보세요.', '평소와 다른 소리나 흔들림이 있는지 확인하세요.'] },
  { code: 'brakes', label: '제동장치', category: '브레이크', checks: ['평소보다 멈추기 어렵거나 밀리는 느낌이 있었는지 확인하세요.', '제동 이상이 느껴지면 사용을 멈추고 담당자에게 문의하세요.'] },
  { code: 'battery', label: '배터리', category: '배터리·충전', checks: ['외출 전 충전 상태를 확인하세요.', '충전기·케이블에 손상이나 평소와 다른 열·냄새가 있는지 확인하세요.'] },
  { code: 'controls', label: '조향·전자제어', category: '조향·주행', checks: ['조작부에 오류 표시나 손상이 있는지 확인하세요.', '평소와 다르게 움직이면 운행을 멈추고 점검을 요청하세요.'] },
  { code: 'seat_frame', label: '좌석·프레임', category: '좌석·프레임', checks: ['좌석과 발판에 흔들림이나 눈에 띄는 손상이 있는지 살펴보세요.', '고정부가 느슨해 보이면 직접 분해하지 말고 점검을 요청하세요.'] },
  { code: 'other', label: '기타', category: '기타', checks: ['평소와 다른 소리·진동·움직임이 있는지 확인하세요.', '이상을 느낀 부위와 상황을 수리 담당자에게 알려주세요.'] },
] as const satisfies ReadonlyArray<{ code: string; label: string; category: RepairCategory; checks: readonly string[] }>;
export type MaintenanceComponent = typeof maintenanceParts[number]['code'];
export type MaintenancePart = {
  component: MaintenanceComponent; historyCount: number; lastRepairAt: string | null;
  includesLegacyHistory: boolean; referencePairs: number; referenceDevices: number;
  medianDays: number | null; rangeDays: [number, number] | null; regressionDays: number | null;
};
export type MaintenanceSnapshot = {
  mobilityDemo?: boolean;
  version: 'maintenance.v1'; deviceId: string; asOf: string;
  referenceStatus: 'available' | 'limited' | 'unavailable'; dataThrough: string | null;
  parts: MaintenancePart[];
};
const finiteNonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const nullableDays = (value: unknown) => value === null || finiteNonnegative(value);
const dateOrNull = (value: unknown) => value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)));
export function validMaintenance(value: unknown, deviceId: string): value is MaintenanceSnapshot {
  if (!value || typeof value !== 'object') return false;
  const s = value as MaintenanceSnapshot;
  return s.version === 'maintenance.v1' && s.deviceId === deviceId && typeof s.asOf === 'string' && Number.isFinite(Date.parse(s.asOf))
    && ['available', 'limited', 'unavailable'].includes(s.referenceStatus) && dateOrNull(s.dataThrough)
    && (s.dataThrough === null || Date.parse(s.dataThrough) <= Date.parse(s.asOf))
    && Array.isArray(s.parts) && s.parts.length === maintenanceParts.length && new Set(s.parts.map((p) => p?.component)).size === maintenanceParts.length
    && s.parts.every((p) => p && maintenanceParts.some((item) => item.code === p.component)
      && Number.isSafeInteger(p.historyCount) && p.historyCount >= 0 && dateOrNull(p.lastRepairAt)
      && (p.historyCount === 0 ? p.lastRepairAt === null : p.lastRepairAt !== null && Date.parse(p.lastRepairAt) <= Date.parse(s.asOf))
      && typeof p.includesLegacyHistory === 'boolean' && Number.isSafeInteger(p.referencePairs) && p.referencePairs >= 0
      && Number.isSafeInteger(p.referenceDevices) && p.referenceDevices >= 0 && nullableDays(p.medianDays) && nullableDays(p.regressionDays)
      && (p.rangeDays === null || Array.isArray(p.rangeDays) && p.rangeDays.length === 2 && p.rangeDays.every(finiteNonnegative) && p.rangeDays[0] <= p.rangeDays[1])
      && (p.medianDays === null
        ? p.referencePairs === 0 && p.referenceDevices === 0 && p.rangeDays === null && p.regressionDays === null
        : s.referenceStatus === 'available' && p.component !== 'other' && p.referencePairs >= 10 && p.referenceDevices >= 5 && p.rangeDays !== null && p.rangeDays[0] <= p.medianDays && p.medianDays <= p.rangeDays[1])
      && (p.regressionDays === null || p.historyCount >= 2))
    && (s.parts.some((p) => p.medianDays !== null) || s.dataThrough === null);
}
export function maintenanceState(part: MaintenancePart | undefined, now: number, issue: boolean) {
  if (issue) return 'reported_issue';
  if (!part) return 'unavailable';
  if (part.lastRepairAt && (now - Date.parse(part.lastRepairAt)) / 86400000 > 180) return 'old_history';
  if (part.historyCount > 0) return 'personal_history';
  return part.medianDays !== null ? 'aggregate' : 'insufficient';
}
export type UsePattern = 'unspecified' | 'frequent' | 'occasional' | 'stored';

/** History-based navigation, not a risk score or an inferred service deadline. */
export function maintenancePriorities(snapshot: MaintenanceSnapshot | undefined) {
  const parts = maintenanceParts.filter((part) => part.code !== 'other');
  return parts.map((part, index) => {
    const history = snapshot?.parts.find((entry) => entry.component === part.code);
    const count = history?.historyCount ?? 0;
    return { ...part, count, index, reason: count > 0
      ? `내 수리 이력 ${count}건 · 사용 전 상태를 살펴보세요.`
      : '개인 수리 기록이 부족해요. 기본 점검부터 확인하세요.' };
  }).sort((a, b) => b.count - a.count || a.index - b.index).slice(0, 3);
}
export function maintenanceTips(month: number, pattern: UsePattern, wet: boolean) {
  const seasonal = month === 12 || month <= 2
    ? { title: '추운 날 외출 전', body: '추운 날에는 배터리 성능과 주행 가능 거리가 달라질 수 있어요. 출발 전 충전 상태를 확인하고 기종별 보관·충전 지침을 따라주세요.' }
    : month >= 6 && month <= 8
      ? { title: '덥고 비가 잦은 시기', body: '기기와 충전기를 젖거나 지나치게 뜨거운 곳에 두지 마세요. 물을 통과하거나 젖은 상태에서 충전하지 말고 기종별 지침을 확인하세요.' }
      : { title: '계절이 바뀌는 시기', body: '외출 전 타이어 외관과 충전 상태를 살펴보세요. 날씨가 추워지면 주행 가능 거리가 평소와 달라질 수 있어요.' };
  return [seasonal,
    ...(pattern === 'frequent' ? [{ title: '자주 외출하는 편이라면', body: '외출 전 충전 상태와 타이어 외관을 확인하세요. 소리·진동이 평소와 다르면 점검을 요청하세요.' }] : []),
    ...(pattern === 'occasional' || pattern === 'stored' ? [{ title: '오랜만에 사용하기 전', body: '충전 상태와 눈에 띄는 손상을 확인하세요. 장기 보관·재충전 방법은 해당 기기의 설명서를 따라주세요.' }] : []),
    ...(wet ? [{ title: '비를 맞았을 때', body: '겉면의 물기를 닦고 해당 기종의 건조 지침을 확인하세요. 전기 부품이 젖었거나 이상이 있으면 충전·사용을 멈추고 담당자에게 문의하세요.' }] : []),
  ];
}
