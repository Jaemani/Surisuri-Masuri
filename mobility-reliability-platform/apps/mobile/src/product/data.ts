import type {
  DeviceSummary,
  DeviceTimelineItem,
  RepairJob,
  RepairWorkOrder,
  RepairerRoleSession,
  UserRoleSession,
  SubsidySummary,
} from './types';

// Demo records are intentionally deterministic so the product prototype is easy to review.
export const demoRepairRequest: RepairWorkOrder = {
  id: 'demo-request-042',
  title: '오른쪽 바퀴에서 소리가 나요',
  createdAt: '2026년 8월 12일',
  status: 'assigned',
  repairer: '따뜻한바퀴 수리센터',
  visitAt: '8월 16일(일) 오후 2:00',
};

export const demoTimeline: DeviceTimelineItem[] = [
  {
    id: 'timeline-1',
    date: '2026. 08. 12',
    title: '수리 요청을 접수했어요',
    detail: '오른쪽 바퀴 소음 · 사진 2장',
    tone: 'orange',
  },
  {
    id: 'timeline-2',
    date: '2026. 07. 28',
    title: '수리를 완료했어요',
    detail: '브레이크 수리 · 수리 항목 1개',
    tone: 'success',
  },
  {
    id: 'timeline-3',
    date: '2026. 04. 05',
    title: '내 기기를 등록했어요',
    detail: '나래 모빌리티 M-22 · 등록번호 MR-2208',
    tone: 'blue',
  },
];

export const demoSubsidy: SubsidySummary = {
  program: '전동보장구 수리 지원금',
  cycle: '2026년 상반기',
  used: 180000,
  total: 300000,
  nextReview: '2026년 9월 1일',
  note: '남은 지원금은 수리센터에서 확인할 수 있어요.',
};

export const demoDevice: DeviceSummary = {
  id: 'demo-device-2208',
  name: '나래 모빌리티 M-22',
  registrationNumber: 'MR-2208',
  registeredAt: '2024년 등록',
  status: 'healthy',
  timeline: demoTimeline,
  maintenance: {
    mobilityDemo: true,
    version: 'maintenance.v1', deviceId: 'demo-device-2208', asOf: '2026-10-22T00:00:00.000Z',
    referenceStatus: 'available', dataThrough: '2026-07-28T00:00:00.000Z',
    // UI fixtures, never training or published research evidence.
    parts: [
      { component: 'wheel_tire', historyCount: 0, lastRepairAt: null, includesLegacyHistory: false, referencePairs: 20, referenceDevices: 8, medianDays: 45, rangeDays: [25, 65], regressionDays: null },
      { component: 'brakes', historyCount: 1, lastRepairAt: '2026-07-28T00:00:00.000Z', includesLegacyHistory: false, referencePairs: 12, referenceDevices: 6, medianDays: 30, rangeDays: [20, 50], regressionDays: null },
      { component: 'battery', historyCount: 0, lastRepairAt: null, includesLegacyHistory: false, referencePairs: 0, referenceDevices: 0, medianDays: null, rangeDays: null, regressionDays: null },
      { component: 'controls', historyCount: 0, lastRepairAt: null, includesLegacyHistory: false, referencePairs: 0, referenceDevices: 0, medianDays: null, rangeDays: null, regressionDays: null },
      { component: 'seat_frame', historyCount: 0, lastRepairAt: null, includesLegacyHistory: false, referencePairs: 0, referenceDevices: 0, medianDays: null, rangeDays: null, regressionDays: null },
      { component: 'other', historyCount: 0, lastRepairAt: null, includesLegacyHistory: false, referencePairs: 0, referenceDevices: 0, medianDays: null, rangeDays: null, regressionDays: null },
    ],
  },
};

export const demoUserRoleSession: UserRoleSession = {
  role: 'user',
  displayName: '김정자 님',
  isDemo: true,
};

export const demoRepairerRoleSession: RepairerRoleSession = {
  role: 'repairer',
  displayName: '따뜻한바퀴 수리센터',
  isDemo: true,
};

export const demoRepairJobs: RepairJob[] = [
  {
    id: 'job-101',
    revision: 3,
    status: 'assigned',
    customerLabel: '김정자',
    device: { publicCode: 'MR-2208', model: '나래 모빌리티 M-22' },
    issue: '오른쪽 바퀴 소음 점검',
    scheduledAt: null,
    scheduleLabel: '일정 협의 필요',
    priority: 'today',
    billedAmountKrw: null,
    submittedAt: null,
    workItems: [],
    allowedActions: ['schedule'],
  },
  {
    id: 'job-102',
    revision: 4,
    status: 'scheduled',
    customerLabel: '이영숙',
    device: { publicCode: 'MR-2311', model: '케어라이드 S-4' },
    issue: '배터리 교체 상담',
    scheduledAt: '2026-08-14T01:30:00.000Z',
    scheduleLabel: '8월 14일(금) 오전 10:30',
    priority: 'scheduled',
    billedAmountKrw: null,
    submittedAt: null,
    workItems: [],
    allowedActions: ['start'],
  },
  {
    id: 'job-103',
    revision: 5,
    status: 'in_progress',
    customerLabel: '최성호',
    device: { publicCode: 'MR-2118', model: '나래 모빌리티 M-18' },
    issue: '정기 점검',
    scheduledAt: '2026-08-19T04:00:00.000Z',
    scheduleLabel: '8월 19일(수) 오후 1:00',
    priority: 'scheduled',
    billedAmountKrw: null,
    submittedAt: null,
    workItems: [],
    allowedActions: ['submit'],
  },
];

export const money = (value: number) => `${value.toLocaleString('ko-KR')}원`;
