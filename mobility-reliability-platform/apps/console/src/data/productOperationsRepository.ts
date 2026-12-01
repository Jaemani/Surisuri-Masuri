export type WorkflowStage = 'new' | 'assigned' | 'submitted' | 'verified'

export type DashboardIcon = 'repair' | 'check' | 'money' | 'device'
export type DashboardTone = 'orange' | 'purple' | 'green' | 'blue'

export type UserRecord = {
  userId: string
  name: string
  code: string
  guardian: null | { name: string; relationship: string; contact: string }
  device: string
  status: string
  last: string
  color: 'peach' | 'blue' | 'lilac' | 'mint' | 'yellow'
  recipientType?: string
  district?: string
  contact?: string
  registeredAt?: string
  deviceCount?: number
  repairCount?: number
  inspectionCount?: number
  lastRepair?: string
  lastInspection?: string
  mobilityStatus?: string
  authStatus?: string
}

export type DeviceRecord = {
  deviceId: string
  userId: string
  id: string
  user: string
  model: string
  health: string
  battery: string
  mileage: string
  inspection: string
  state: string
  timeline: DeviceTimelineItem[]
}

/** A safe, read-only event for the device detail timeline. */
export type DeviceTimelineItem = {
  id: string
  date: string
  title: string
  detail: string
  tone: 'success' | 'warning' | 'info'
}

export type RepairRecord = {
  id: string
  userId: string
  deviceId: string
  serviceInstitutionId: string | null
  repairerId: string | null
  user: string
  device: string
  issue: string
  request: string
  partner: string
  amount: string
  workItems: Array<{ categoryCode: string; categoryLabel: string; actionCode: string; actionLabel: string; quantity: number; lineAmountKrw: number }>
  stage: WorkflowStage
  domainStatus: DomainRepairStatus
  priority: '높음' | '보통' | '낮음'
  /** Server projection revision. Required for a production status transition. */
  revision: number
  publicFundingInvolved: boolean
  billedAmountKrw: number | null
  subsidyContext: null | {
    accountId: string
    personId: string
    policyVersionId: string
    decisionId?: string
    reservedAmountKrw: number
    executedAmountKrw: number
    executionState: 'verification_required' | 'execution_pending' | 'executed'
  }
  /** Immutable imported history, not an active repair workflow. */
  historical?: boolean
}

export type LedgerEntry = {
  transactionId: string
  transactionType: SubsidyTransactionType
  date: string
  id: string
  user: string
  item: string
  amount: string
  amountKrw: number
  state: '예약' | '집행 완료' | '예약 취소'
  actor: string
}

export type InspectionRecord = {
  id: string
  repairId?: string | null
  userId: string
  deviceId: string
  user: string
  device: string
  due: string
  source: string
  reason: string
  status: string
  tone: 'success' | 'warning' | 'info' | 'muted'
  evidence: string[]
  missing: string
  action: string
  score: string
  confidence: string
}

export type RepairerRecord = { repairerId: string; name: string; role: string }

export type PartnerRecord = {
  institutionId: string
  name: string
  contact: string
  repairers: RepairerRecord[]
  active: string
  completed: string
  sla: string
  tone: 'success' | 'warning'
}

export type ReportRecord = {
  title: string
  type: string
  date: string
  state: string
  facts: string
}

export type ServiceStatusRecord = {
  name: string
  detail: string
  value: string
  status: string
  tone: 'success' | 'warning'
}

export type DashboardMetric = {
  label: string
  value: string
  suffix: string
  trend: string
  tone: DashboardTone
  icon: DashboardIcon
}

export type DashboardAttention = {
  icon: 'repair' | 'check' | 'device'
  color: 'orange' | 'purple' | 'blue'
  title: string
  description: string
  time: string
  action: string
  destination: 'repairs' | 'inspections' | 'devices'
}

export type DashboardBar = {
  day: string
  value: number
  active?: boolean
  muted?: boolean
}

export type DashboardData = {
  metrics: DashboardMetric[]
  attention: DashboardAttention[]
  weeklyBars: DashboardBar[]
  weeklyChange: string
}

export type RepairAdvanceCommand = {
  type: 'repair.advance'
  repairId: string
  actorId: string
  /** Optional demo-only context collected by the stage-aware console form. */
  repairStationId?: string
  repairerFirebaseUid?: string
  note?: string
}

export type DomainRepairStatus =
  | 'requested'
  | 'under_review'
  | 'assigned'
  | 'scheduled'
  | 'in_progress'
  | 'repairer_submitted'
  | 'needs_correction'
  | 'center_verified'
  | 'completed'
  | 'reopened'
  | 'rejected'
  | 'cancelled'

/**
 * Explicit domain command used by a real operations screen. `actorId` is
 * deliberately absent: the command API derives it from the ID token.
 */
type RepairTransitionBase = {
  repairRequestId: string
  expectedRevision: number
}

export type RepairTransitionCommand =
  | (RepairTransitionBase & { toStatus: 'under_review' | 'completed' | 'reopened' | 'rejected' | 'cancelled'; note?: string })
  | (RepairTransitionBase & { toStatus: 'assigned'; repairStationId: string; repairerFirebaseUid: string; note?: string })
  | (RepairTransitionBase & { toStatus: 'needs_correction'; note?: string })
  | (RepairTransitionBase & { toStatus: 'center_verified'; subsidyAccountId?: string; subsidyDecisionId: string; note?: string })

export type SubsidyTransactionType = 'allocation' | 'reservation' | 'execution' | 'release' | 'adjustment' | 'reversal'

export type SubsidyCommand = {
  accountId: string
  personId: string
  policyVersionId: string
  transactionType: SubsidyTransactionType
  amountKrw: number
  workOrderId?: string
  reversesTransactionId?: string
  reasonCode: string
  note?: string
}

export type CommandReceipt = {
  commandType: 'create_repair_request' | 'transition_repair_request' | 'append_subsidy_transaction'
  tenantId: string
  resourceId: string
  eventId: string
  revision?: number
  status?: DomainRepairStatus
  transactionId?: string
  idempotent?: boolean
}

export type RepairTransitionResult = {
  repair: RepairRecord
  repairs: RepairRecord[]
  ledger: LedgerEntry[]
  nextStage: WorkflowStage | null
}

export type FundingAuthorityResult = {
  verification: 'verified'
  execution: 'executed' | 'pending'
  reason?: 'projection_refresh_failed' | 'projection_not_confirmed' | 'execution_failed' | 'execution_refresh_failed' | 'execution_not_confirmed'
  error?: unknown
}

/**
 * Product Operations is a read model and domain-command boundary for the console.
 *
 * Expected Domain Command API:
 *   console UI -> authenticated command gateway -> domain worker -> projections
 *
 * Commands should carry an explicit type, target id, actor id, and idempotency
 * key in the production gateway. The repository intentionally does not write
 * Firestore; it either delegates to that command API or, for the demo adapter,
 * applies a deterministic in-memory transition.
 */
export interface ProductOperationsRepository {
  readonly researchAnalysisSource?: 'managed' | 'fixture'
  loadResearchAnalysis?(): Promise<unknown>
  loadDashboard(): Promise<DashboardData>
  listUsers(): Promise<UserRecord[]>
  listDevices(): Promise<DeviceRecord[]>
  listRepairs(): Promise<RepairRecord[]>
  listLedger(): Promise<LedgerEntry[]>
  listInspections(): Promise<InspectionRecord[]>
  listPartners(): Promise<PartnerRecord[]>
  listReports(): Promise<ReportRecord[]>
  listServices(): Promise<ServiceStatusRecord[]>
  advanceRepair(command: RepairAdvanceCommand): Promise<RepairTransitionResult>
  transitionRepair(command: RepairTransitionCommand): Promise<CommandReceipt>
  appendSubsidyTransaction(command: SubsidyCommand): Promise<CommandReceipt>
}

/**
 * Compose two independent authoritative commands without pretending they are
 * atomic. Once verification succeeds, failures only return a pending outcome;
 * this function never resubmits the verification mutation.
 */
export async function runCenterVerificationAndSubsidyExecution(input: {
  repository: ProductOperationsRepository
  repair: RepairRecord
  note?: string
  refresh: () => Promise<RepairRecord[]>
}): Promise<FundingAuthorityResult> {
  const { repository, repair } = input
  const context = repair.subsidyContext
  if (!context || !Number.isSafeInteger(repair.billedAmountKrw) || (repair.billedAmountKrw ?? 0) <= 0) throw new OperationsRepositoryError('INVALID_PROJECTION', 'The repair projection does not contain a positive validated subsidy amount.')
  const billedAmountKrw = repair.billedAmountKrw as number
  if (!context.decisionId) throw new OperationsRepositoryError('SUBSIDY_DECISION_REQUIRED', 'A recorded subsidy decision is required before center verification.')
  if (context.reservedAmountKrw < billedAmountKrw) throw new OperationsRepositoryError('RESERVATION_REQUIRED', 'The work order does not have enough reserved subsidy balance for execution.')
  if (repair.domainStatus !== 'center_verified' && repair.domainStatus !== 'completed') {
    await repository.transitionRepair({ repairRequestId: repair.id, expectedRevision: repair.revision, toStatus: 'center_verified', subsidyAccountId: context.accountId, subsidyDecisionId: context.decisionId, ...optional('note', input.note) })
    let refreshed: RepairRecord[]
    try {
      refreshed = await input.refresh()
    } catch (error) {
      return { verification: 'verified', execution: 'pending', reason: 'projection_refresh_failed', error }
    }
    const verified = refreshed.find((item) => item.id === repair.id)
    if (!verified || verified.domainStatus !== 'center_verified') return { verification: 'verified', execution: 'pending', reason: 'projection_not_confirmed' }
  }
  try {
    await repository.appendSubsidyTransaction({ accountId: context.accountId, personId: context.personId, policyVersionId: context.policyVersionId, transactionType: 'execution', amountKrw: billedAmountKrw, workOrderId: repair.id, reasonCode: 'CENTER_VERIFIED_REPAIR_EXECUTION' })
  } catch (error) {
    try { await input.refresh() } catch { /* later recovery is read-only */ }
    return { verification: 'verified', execution: 'pending', reason: 'execution_failed', error }
  }
  let executionProjection: RepairRecord[]
  try {
    executionProjection = await input.refresh()
  } catch (error) {
    return { verification: 'verified', execution: 'pending', reason: 'execution_refresh_failed', error }
  }
  const executed = executionProjection.find((item) => item.id === repair.id)
  if (executed?.subsidyContext?.executionState !== 'executed') {
    return { verification: 'verified', execution: 'pending', reason: 'execution_not_confirmed' }
  }
  return { verification: 'verified', execution: 'executed' }
}

export class NotConfiguredError extends Error {
  readonly code = 'NOT_CONFIGURED'

  constructor(operation: string) {
    super(`NOT_CONFIGURED: Firebase Operations Repository is not configured for ${operation}.`)
    this.name = 'NotConfiguredError'
  }
}

export type OperationsRepositoryErrorCode =
  | 'NOT_CONFIGURED'
  | 'AUTH_REQUIRED'
  | 'APP_CHECK_REQUIRED'
  | 'NETWORK_FAILURE'
  | 'REQUEST_REJECTED'
  | 'INVALID_PROJECTION'
  | 'INVALID_COMMAND_RESULT'
  | 'INVALID_COMMAND'

/** A typed, non-demo failure. Production callers must not silently fall back. */
export class OperationsRepositoryError extends Error {
  constructor(readonly code: OperationsRepositoryErrorCode | string, message: string, readonly status?: number) {
    super(message)
    this.name = 'OperationsRepositoryError'
  }
}

const demoDashboard: DashboardData = {
  metrics: [
    { label: '전체 수리 요청', value: '5', suffix: '건', trend: '현재 운영 데이터 기준', tone: 'orange', icon: 'repair' },
    { label: '점검 검토 기록', value: '4', suffix: '건', trend: '근거와 다음 조치 확인', tone: 'purple', icon: 'check' },
    { label: '이번 달 지원금', value: '₩2,480,000', suffix: '', trend: '예산의 62% 집행', tone: 'green', icon: 'money' },
    { label: '데이터 동기화 상태', value: '98.7', suffix: '%', trend: '최근 24시간 기준', tone: 'blue', icon: 'device' },
  ],
  attention: [
    { icon: 'repair', color: 'orange', title: '새 수리 요청 1건', description: '박정호님 · 주행 중 좌측 쏠림', time: '8분 전', action: '배정하기', destination: 'repairs' },
    { icon: 'check', color: 'purple', title: '예방점검 예정 3건', description: '이번 주 안에 방문 일정을 잡아주세요', time: '기한 임박', action: '일정 보기', destination: 'inspections' },
    { icon: 'device', color: 'blue', title: '동기화 대기 기기 1대', description: '이경자님 · 마지막 연결 1일 전', time: '확인 필요', action: '상태 보기', destination: 'devices' },
  ],
  weeklyBars: [
    { day: '월', value: 4 },
    { day: '화', value: 7 },
    { day: '수', value: 5 },
    { day: '목', value: 9, active: true },
    { day: '금', value: 3, muted: true },
    { day: '토', value: 2, muted: true },
    { day: '일', value: 1, muted: true },
  ],
  weeklyChange: '+18%',
}

const demoUsers: UserRecord[] = [
  { userId: 'person-kim', name: '김정자', code: 'C-1042', guardian: null, device: 'MR-2208', status: '정상', last: '오늘 09:42', color: 'peach' },
  { userId: 'person-park', name: '박정호', code: 'C-1038', guardian: { name: '박민지', relationship: '딸', contact: '010-****-2048' }, device: 'MOB-23991', status: '점검 권장', last: '어제 17:20', color: 'blue' },
  { userId: 'person-lee', name: '이경자', code: 'C-1031', guardian: null, device: 'MOB-23874', status: '동기화 대기', last: '08. 11. 15:08', color: 'lilac' },
  { userId: 'person-choi', name: '최민수', code: 'C-1019', guardian: { name: '최유진', relationship: '아들', contact: '010-****-7312' }, device: 'MOB-23703', status: '정상', last: '오늘 08:11', color: 'mint' },
  { userId: 'person-yoon', name: '윤옥순', code: 'C-0998', guardian: { name: '김옥희', relationship: '딸', contact: '010-****-5190' }, device: 'MOB-23218', status: '데이터 부족', last: '08. 09. 11:56', color: 'yellow' },
]

const demoDevices: DeviceRecord[] = [
  {
    deviceId: 'device-kim', userId: 'person-kim', id: 'MR-2208', user: '김정자', model: '나래 모빌리티 M-22', health: '양호', battery: '78%', mileage: '1,284 km', inspection: '2026. 09. 03', state: '정상',
    timeline: [
      { id: 'MR-2208-repair-1', date: '2026. 08. 08', title: '타이어 점검을 완료했어요', detail: '바퀴·타이어 점검 기록', tone: 'success' },
      { id: 'MR-2208-inspection-1', date: '2026. 08. 07', title: '예방점검 일정을 확인했어요', detail: '다음 점검일 2026. 09. 03', tone: 'info' },
      { id: 'MR-2208-device-1', date: '2024. 04. 05', title: '기기를 등록했어요', detail: '나래 모빌리티 M-22', tone: 'info' },
    ],
  },
  {
    deviceId: 'device-park', userId: 'person-park', id: 'MOB-23991', user: '박정호', model: '오르빗 S1', health: '점검 권장', battery: '42%', mileage: '2,810 km', inspection: '2026. 08. 16', state: '주의',
    timeline: [
      { id: 'MOB-23991-alert-1', date: '2026. 08. 13', title: '점검을 권장해요', detail: '조향부 진동 증가가 확인됐어요', tone: 'warning' },
      { id: 'MOB-23991-repair-1', date: '2026. 08. 13', title: '수리 요청을 접수했어요', detail: '주행 중 좌측 쏠림', tone: 'info' },
      { id: 'MOB-23991-device-1', date: '2023. 10. 18', title: '기기를 등록했어요', detail: '오르빗 S1', tone: 'info' },
    ],
  },
  {
    deviceId: 'device-lee', userId: 'person-lee', id: 'MOB-23874', user: '이경자', model: '나래 모빌리티 M-22', health: '데이터 부족', battery: '61%', mileage: '—', inspection: '2026. 08. 14', state: '대기',
    timeline: [
      { id: 'MOB-23874-sync-1', date: '2026. 08. 11', title: '주행 기록 동기화를 기다리고 있어요', detail: '최근 3일의 기록이 필요해요', tone: 'warning' },
      { id: 'MOB-23874-repair-1', date: '2026. 08. 12', title: '수리 요청을 접수했어요', detail: '충전 단자 접촉 불량', tone: 'info' },
      { id: 'MOB-23874-device-1', date: '2023. 08. 22', title: '기기를 등록했어요', detail: '나래 모빌리티 M-22', tone: 'info' },
    ],
  },
  {
    deviceId: 'device-choi', userId: 'person-choi', id: 'MOB-23703', user: '최민수', model: '모빌리티 K3', health: '양호', battery: '88%', mileage: '948 km', inspection: '2026. 09. 22', state: '정상',
    timeline: [
      { id: 'MOB-23703-repair-1', date: '2026. 08. 12', title: '수리 결과가 제출됐어요', detail: '등받이 고정 레버 교체 · 센터 검토 대기', tone: 'info' },
      { id: 'MOB-23703-inspection-1', date: '2026. 08. 10', title: '정기 점검 일정을 등록했어요', detail: '다음 점검일 2026. 09. 22', tone: 'info' },
      { id: 'MOB-23703-device-1', date: '2024. 01. 15', title: '기기를 등록했어요', detail: '모빌리티 K3', tone: 'info' },
    ],
  },
  {
    deviceId: 'device-yoon', userId: 'person-yoon', id: 'MOB-23218', user: '윤옥순', model: '한빛 P5', health: '점검 예정', battery: '55%', mileage: '1,730 km', inspection: '2026. 08. 18', state: '주의',
    timeline: [
      { id: 'MOB-23218-repair-1', date: '2026. 08. 12', title: '배터리 단자 정비를 완료했어요', detail: '전원·배터리 연결부 정비 기록', tone: 'success' },
      { id: 'MOB-23218-inspection-1', date: '2026. 08. 09', title: '정기 점검 일정을 등록했어요', detail: '다음 점검일 2026. 08. 18', tone: 'info' },
      { id: 'MOB-23218-device-1', date: '2022. 11. 04', title: '기기를 등록했어요', detail: '한빛 P5', tone: 'info' },
    ],
  },
]

const demoRepairs: RepairRecord[] = [
  { id: 'SR-2026-081', userId: 'person-park', deviceId: 'device-park', serviceInstitutionId: null, repairerId: null, user: '박정호', device: 'MOB-23991', issue: '주행 중 좌측 쏠림', request: '오늘 08:35', partner: '미배정', amount: '₩180,000', workItems: [], stage: 'new', domainStatus: 'requested', priority: '높음', revision: 1, publicFundingInvolved: true, billedAmountKrw: null, subsidyContext: { accountId: 'account-park', personId: 'person-park', policyVersionId: 'policy-2026', reservedAmountKrw: 180000, executedAmountKrw: 0, executionState: 'verification_required' } },
  { id: 'SR-2026-079', userId: 'person-lee', deviceId: 'device-lee', serviceInstitutionId: 'station-hanmaeum', repairerId: 'demo-repairer-kim', user: '이경자', device: 'MOB-23874', issue: '충전 단자 접촉 불량', request: '어제 16:10', partner: '따뜻한바퀴 수리센터', amount: '₩95,000', workItems: [], stage: 'assigned', domainStatus: 'in_progress', priority: '보통', revision: 3, publicFundingInvolved: true, billedAmountKrw: null, subsidyContext: { accountId: 'account-lee', personId: 'person-lee', policyVersionId: 'policy-2026', reservedAmountKrw: 0, executedAmountKrw: 0, executionState: 'verification_required' } },
  { id: 'SR-2026-074', userId: 'person-choi', deviceId: 'device-choi', serviceInstitutionId: 'station-carewheel', repairerId: 'demo-repairer-jang', user: '최민수', device: 'MOB-23703', issue: '등받이 고정 레버 교체', request: '08. 10. 11:22', partner: '케어휠 수리소', amount: '₩72,000', workItems: [{ categoryCode: 'seat_frame', categoryLabel: '시트·프레임', actionCode: 'replace', actionLabel: '교체', quantity: 1, lineAmountKrw: 72000 }], stage: 'submitted', domainStatus: 'repairer_submitted', priority: '보통', revision: 4, publicFundingInvolved: true, billedAmountKrw: 72000, subsidyContext: { accountId: 'account-choi', personId: 'person-choi', policyVersionId: 'policy-2026', decisionId: 'decision-SR-2026-074', reservedAmountKrw: 72000, executedAmountKrw: 0, executionState: 'verification_required' } },
  { id: 'SR-2026-069', userId: 'person-kim', deviceId: 'device-kim', serviceInstitutionId: 'station-hanmaeum', repairerId: 'demo-repairer-kim', user: '김정자', device: 'MR-2208', issue: '타이어 마모 점검', request: '08. 08. 14:05', partner: '따뜻한바퀴 수리센터', amount: '₩58,000', workItems: [{ categoryCode: 'wheel_tire', categoryLabel: '바퀴·타이어', actionCode: 'inspect', actionLabel: '점검', quantity: 1, lineAmountKrw: 58000 }], stage: 'verified', domainStatus: 'center_verified', priority: '낮음', revision: 5, publicFundingInvolved: true, billedAmountKrw: 58000, subsidyContext: { accountId: 'account-kim', personId: 'person-kim', policyVersionId: 'policy-2026', decisionId: 'decision-SR-2026-069', reservedAmountKrw: 0, executedAmountKrw: 58000, executionState: 'executed' } },
  { id: 'SR-2026-068', userId: 'person-yoon', deviceId: 'device-yoon', serviceInstitutionId: 'station-carewheel', repairerId: 'demo-repairer-jang', user: '윤옥순', device: 'MOB-23218', issue: '배터리 단자 정비', request: '08. 07. 10:20', partner: '케어휠 수리소', amount: '₩72,000', workItems: [{ categoryCode: 'battery_power', categoryLabel: '배터리·전원', actionCode: 'repair', actionLabel: '정비', quantity: 1, lineAmountKrw: 72000 }], stage: 'verified', domainStatus: 'completed', priority: '보통', revision: 6, publicFundingInvolved: true, billedAmountKrw: 72000, subsidyContext: { accountId: 'account-yoon', personId: 'person-yoon', policyVersionId: 'policy-2026', decisionId: 'decision-SR-2026-068', reservedAmountKrw: 0, executedAmountKrw: 72000, executionState: 'executed' } },
]

const demoLedger: LedgerEntry[] = [
  { transactionId: 'tx-reserve-081', transactionType: 'reservation', date: '08. 13', id: 'SR-2026-081', user: '박정호', item: '조향부 점검 및 교정', amount: '₩180,000', amountKrw: 180000, state: '예약', actor: '김은정 담당자' },
  { transactionId: 'tx-execute-068', transactionType: 'execution', date: '08. 12', id: 'SR-2026-068', user: '윤옥순', item: '배터리 단자 정비', amount: '₩72,000', amountKrw: 72000, state: '집행 완료', actor: '케어휠 수리소' },
  { transactionId: 'tx-execute-069', transactionType: 'execution', date: '08. 08', id: 'SR-2026-069', user: '김정자', item: '타이어 마모 점검', amount: '₩58,000', amountKrw: 58000, state: '집행 완료', actor: '김은정 담당자' },
  { transactionId: 'tx-reserve-074', transactionType: 'reservation', date: '08. 10', id: 'SR-2026-074', user: '최민수', item: '등받이 고정 레버 교체', amount: '₩72,000', amountKrw: 72000, state: '예약', actor: '김은정 담당자' },
]

const demoInspections: InspectionRecord[] = [
  { id: 'INS-DEMO-01', repairId: 'SR-2026-081', userId: 'person-park', deviceId: 'device-park', user: '박정호', device: 'MOB-23991', due: '오늘 확인', source: '이용자 접수', reason: '“주행 중 좌측 쏠림”으로 접수된 요청', status: '담당자 검토', tone: 'warning', evidence: ['연결된 수리 요청 SR-2026-081', '이용자 박정호 · 기기 MOB-23991'], missing: '수리사 점검 결과와 부품 연결', action: '수리 요청에서 확인', score: '주의', confidence: '운영 사실' },
  { id: 'INS-DEMO-02', repairId: 'SR-2026-079', userId: 'person-lee', deviceId: 'device-lee', user: '이경자', device: 'MOB-23874', due: '판정 없음', source: '데이터 품질', reason: '최근 주행 요약을 확인할 수 없음', status: '판단 유보', tone: 'muted', evidence: ['연결된 수리 요청 SR-2026-079', '마지막 동기화 3일 전'], missing: '판정 시점 거리 요약', action: '동기화 상태 확인', score: '데이터 부족', confidence: '—' },
  { id: 'INS-DEMO-03', repairId: 'SR-2026-068', userId: 'person-yoon', deviceId: 'device-yoon', user: '윤옥순', device: 'MOB-23218', due: '08. 18', source: '운영 일정', reason: '완료 수리 후 정기점검일 도래', status: '일정 확인', tone: 'info', evidence: ['완료 수리 SR-2026-068', '센터 등록 점검일 2026. 08. 18'], missing: '모델 판정 없음 · 일정 근거만 사용', action: '일정 검토', score: '관찰', confidence: '보통' },
  { id: 'INS-DEMO-04', repairId: 'SR-2026-074', userId: 'person-choi', deviceId: 'device-choi', user: '최민수', device: 'MOB-23703', due: '09. 22', source: '제출 이력', reason: '수리 결과 제출 후 센터 검토 일정 확인', status: '센터 검토 대기', tone: 'warning', evidence: ['제출 수리 SR-2026-074', '센터 등록 점검일 2026. 09. 22'], missing: '센터 검증 및 실제 신뢰성 현장 지표 없음', action: '제출 결과 검토', score: '검토 필요', confidence: '운영 사실' },
]

const demoPartners: PartnerRecord[] = [
  { institutionId: 'station-hanmaeum', name: '따뜻한바퀴 수리센터', contact: '02-321-8842', repairers: [{ repairerId: 'demo-repairer-kim', name: '박민수', role: '수리 담당자' }], active: '1건', completed: '18건', sla: '1.4일', tone: 'success' },
  { institutionId: 'station-carewheel', name: '케어휠 수리소', contact: '02-884-2011', repairers: [{ repairerId: 'demo-repairer-jang', name: '장유진', role: '수리 담당자' }], active: '1건', completed: '12건', sla: '2.1일', tone: 'warning' },
  { institutionId: 'station-western', name: '서부 보장구 센터', contact: '02-771-0390', repairers: [{ repairerId: 'demo-repairer-lee', name: '이재훈', role: '수리 담당자' }], active: '0건', completed: '24건', sla: '1.1일', tone: 'success' },
]

const demoReports: ReportRecord[] = [
  { title: '7월 기관 운영 리포트', type: '월간 운영', date: '2026. 08. 01', state: '발행 완료', facts: '18' },
  { title: '수리 지원금 집행 현황', type: '재정·감사', date: '2026. 08. 08', state: '검토 중', facts: '12' },
  { title: '예방점검 우선순위 목록', type: '점검 운영', date: '2026. 08. 12', state: '초안', facts: '9' },
]

const demoServices: ServiceStatusRecord[] = [
  { name: '모바일 수집', detail: '최근 24시간 수집 성공률', value: '98.7%', status: '정상', tone: 'success' },
  { name: '동기화 큐', detail: '미처리 이벤트 14건 · 최대 12분', value: '양호', status: '정상', tone: 'success' },
  { name: '상태 projection', detail: '마지막 처리 지연 4분', value: '4분', status: '정상', tone: 'success' },
  { name: '보고서 검증', detail: '최근 30일 검증 실패 1건', value: '주의', status: '확인 필요', tone: 'warning' },
]

const clone = <T,>(value: T): T => structuredClone(value)

export class DemoOperationsRepository implements ProductOperationsRepository {
  readonly researchAnalysisSource = 'fixture' as const
  private repairs = clone(demoRepairs)
  private ledger = clone(demoLedger)

  async loadDashboard() { return clone(demoDashboard) }
  async listUsers() { return clone(demoUsers) }
  async listDevices() { return clone(demoDevices) }
  async listRepairs() { return clone(this.repairs) }
  async listLedger() { return clone(this.ledger) }
  async listInspections() { return clone(demoInspections) }
  async listPartners() { return clone(demoPartners) }
  async listReports() { return clone(demoReports) }
  async listServices() { return clone(demoServices) }

  async advanceRepair(command: RepairAdvanceCommand): Promise<RepairTransitionResult> {
    const repair = this.repairs.find((item) => item.id === command.repairId)
    if (!repair) throw new Error(`REPAIR_NOT_FOUND: ${command.repairId}`)

    const order: WorkflowStage[] = ['new', 'assigned', 'submitted', 'verified']
    const index = order.indexOf(repair.stage)
    const nextStage = index >= 0 && index < order.length - 1 ? order[index + 1] : null
    if (!nextStage) return { repair: clone(repair), repairs: clone(this.repairs), ledger: clone(this.ledger), nextStage: null }

    const serviceInstitutionId = command.repairStationId ?? 'station-hanmaeum'
    const institution = demoPartners.find((partner) => partner.institutionId === serviceInstitutionId)
    const repairerId = command.repairerFirebaseUid ?? institution?.repairers[0]?.repairerId
    if (!institution || !repairerId || !institution.repairers.some((repairer) => repairer.repairerId === repairerId)) {
      throw new OperationsRepositoryError('INVALID_COMMAND', '선택한 수리자가 해당 수리기관에 소속되어 있지 않습니다.', 400)
    }
    const updated = {
      ...repair,
      stage: nextStage,
      domainStatus: nextStage === 'assigned' ? 'assigned' as const : nextStage === 'submitted' ? 'repairer_submitted' as const : nextStage === 'verified' ? 'center_verified' as const : repair.domainStatus,
      partner: nextStage === 'assigned' ? institution.name : repair.partner,
      serviceInstitutionId: nextStage === 'assigned' ? institution.institutionId : repair.serviceInstitutionId,
      repairerId: nextStage === 'assigned' ? repairerId : repair.repairerId,
      revision: repair.revision + 1,
    }
    this.repairs = this.repairs.map((item) => item.id === updated.id ? updated : item)
    return { repair: clone(updated), repairs: clone(this.repairs), ledger: clone(this.ledger), nextStage }
  }

  async transitionRepair(command: RepairTransitionCommand): Promise<CommandReceipt> {
    const repair = this.repairs.find((item) => item.id === command.repairRequestId)
    if (!repair) throw new Error(`REPAIR_NOT_FOUND: ${command.repairRequestId}`)
    if (repair.revision !== command.expectedRevision) throw new OperationsRepositoryError('REQUEST_REJECTED', 'REVISION_CONFLICT: reload before changing this repair.', 409)
    const nextRevision = repair.revision + 1
    const stage = command.toStatus === 'center_verified' || command.toStatus === 'completed' ? 'verified' : command.toStatus === 'assigned' ? 'assigned' : repair.stage
    const subsidyContext = command.toStatus === 'center_verified' && repair.subsidyContext
      ? { ...repair.subsidyContext, decisionId: command.subsidyDecisionId, executionState: 'execution_pending' as const }
      : repair.subsidyContext
    const assignedInstitution = command.toStatus === 'assigned' ? demoPartners.find((partner) => partner.institutionId === command.repairStationId) : undefined
    if (command.toStatus === 'assigned' && (!assignedInstitution || !assignedInstitution.repairers.some((repairer) => repairer.repairerId === command.repairerFirebaseUid))) {
      throw new OperationsRepositoryError('INVALID_COMMAND', '선택한 수리자가 해당 수리기관에 소속되어 있지 않습니다.', 400)
    }
    this.repairs = this.repairs.map((item) => item.id === repair.id ? {
      ...item,
      domainStatus: command.toStatus,
      stage,
      revision: nextRevision,
      subsidyContext,
      serviceInstitutionId: assignedInstitution?.institutionId ?? item.serviceInstitutionId,
      repairerId: command.toStatus === 'assigned' ? command.repairerFirebaseUid : item.repairerId,
      partner: assignedInstitution?.name ?? item.partner,
    } : item)
    return { commandType: 'transition_repair_request', tenantId: 'demo-tenant', resourceId: repair.id, eventId: `demo-event-${repair.id}-${nextRevision}`, revision: nextRevision, status: command.toStatus }
  }

  async appendSubsidyTransaction(command: SubsidyCommand): Promise<CommandReceipt> {
    const repair = command.workOrderId ? this.repairs.find((item) => item.id === command.workOrderId) : undefined
    if (command.transactionType === 'execution' && repair?.domainStatus !== 'center_verified' && repair?.domainStatus !== 'completed') {
      throw new OperationsRepositoryError('EXECUTION_STATUS_INVALID', '지원금 집행은 센터 검증 후에만 가능합니다.', 409)
    }
    if (command.transactionType === 'execution' && repair) {
      const reservedKrw = this.ledger.filter((entry) => entry.id === repair.id && entry.transactionType === 'reservation').reduce((sum, entry) => sum + entry.amountKrw, 0)
      const executedKrw = this.ledger.filter((entry) => entry.id === repair.id && entry.transactionType === 'execution').reduce((sum, entry) => sum + entry.amountKrw, 0)
      if (command.amountKrw > reservedKrw - executedKrw) throw new OperationsRepositoryError('LEDGER_EXECUTION_EXCEEDS_RESERVATION', '지원금 집행액이 남은 예약액을 초과합니다.', 409)
    }
    const transactionId = `demo-${command.transactionType}-${command.workOrderId ?? command.accountId}`
    if (command.transactionType === 'execution' && repair) {
      this.repairs = this.repairs.map((item) => item.id === repair.id && item.subsidyContext ? { ...item, subsidyContext: { ...item.subsidyContext, reservedAmountKrw: item.subsidyContext.reservedAmountKrw - command.amountKrw, executedAmountKrw: item.subsidyContext.executedAmountKrw + command.amountKrw, executionState: 'executed' as const } } : item)
      if (!this.ledger.some((entry) => entry.transactionId === transactionId)) {
        this.ledger = [{ transactionId, transactionType: 'execution', date: '08. 13', id: repair.id, user: repair.user, item: repair.workItems.map((item) => `${item.categoryLabel} ${item.actionLabel}`).join(', ') || '수리 지원금 집행', amount: `₩${command.amountKrw.toLocaleString('ko-KR')}`, amountKrw: command.amountKrw, state: '집행 완료', actor: '성동구 기관 담당자' }, ...this.ledger]
      }
    }
    return { commandType: 'append_subsidy_transaction', tenantId: 'demo-tenant', resourceId: command.accountId, eventId: `demo-ledger-${command.accountId}`, transactionId }
  }
}

/** Firebase Auth/App Check values are injected at the app composition root.
 * This module deliberately has no Firebase client, Firestore SDK, or direct
 * write capability. */
export interface OperationsTokenProvider {
  tenantId: string
  getIdToken(): Promise<string>
  getAppCheckToken(): Promise<string>
}

export interface OperationsApiEndpoints {
  projections: {
    dashboard: string
    users: string
    devices: string
    repairs: string
    ledger: string
    inspections: string
    partners: string
    reports: string
    services: string
    research_analysis?: string
  }
  transitionRepairRequest: string
  appendSubsidyTransaction: string
}

/**
 * The deployed Functions surface has one read endpoint for the console. The
 * projection name is a query parameter, rather than a path segment. Keeping
 * this construction in one place prevents a client from accidentally calling
 * an endpoint that does not exist in the production Functions bundle.
 */
export type OperationsEndpointOptions = {
  baseUrl: string
  commandBaseUrl?: string
}

const consoleProjectionNames: Array<keyof OperationsApiEndpoints['projections']> = [
  'dashboard', 'users', 'devices', 'repairs', 'ledger', 'inspections', 'partners', 'reports', 'services', 'research_analysis',
]

export function createOperationsApiEndpoints(options: OperationsEndpointOptions): OperationsApiEndpoints {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/, '')
  const commandBaseUrl = (options.commandBaseUrl ?? options.baseUrl).trim().replace(/\/+$/, '')
  if (!baseUrl) throw new Error('A console operations API base URL is required.')
  if (!commandBaseUrl) throw new Error('A console command API base URL is required.')

  const snapshotUrl = `${baseUrl}/getConsoleOperationsSnapshot`
  const projections = Object.fromEntries(
    consoleProjectionNames.map((projection) => [projection, `${snapshotUrl}?projection=${encodeURIComponent(projection)}`]),
  ) as OperationsApiEndpoints['projections']
  return {
    projections,
    transitionRepairRequest: `${commandBaseUrl}/transitionRepairRequest`,
    appendSubsidyTransaction: `${commandBaseUrl}/appendSubsidyTransaction`,
  }
}

/** Explicitly named alias for app composition roots. */
export const createConsoleOperationsApiEndpoints = createOperationsApiEndpoints

export interface FirebaseOperationsRepositoryDependencies {
  tokens: OperationsTokenProvider
  /** Either provide explicit endpoint URLs or a Functions origin. */
  endpoints?: OperationsApiEndpoints
  baseUrl?: string
  commandBaseUrl?: string
  fetch?: typeof fetch
  /** Injectable for deterministic tests. Production defaults to crypto.randomUUID(). */
  createIdempotencyKey?: () => string
}

type ProjectionParser<T> = (value: unknown) => T

const optional = <T,>(key: string, value: T | undefined): Record<string, T> => value === undefined ? {} : { [key]: value }

const asRecord = (value: unknown, code = 'INVALID_PROJECTION'): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new OperationsRepositoryError(code, 'The server response does not match the expected projection.')
  return value as Record<string, unknown>
}

const stringAt = (value: Record<string, unknown>, key: string): string => {
  if (typeof value[key] !== 'string') throw new OperationsRepositoryError('INVALID_PROJECTION', `Projection field ${key} must be a string.`)
  return value[key]
}

const numberAt = (value: Record<string, unknown>, key: string): number => {
  if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) throw new OperationsRepositoryError('INVALID_PROJECTION', `Projection field ${key} must be a finite number.`)
  return value[key]
}

const integerAt = (value: Record<string, unknown>, key: string, minimum: number, maximum = Number.MAX_SAFE_INTEGER): number => {
  const candidate = value[key]
  if (typeof candidate !== 'number' || !Number.isSafeInteger(candidate) || candidate < minimum || candidate > maximum) throw new OperationsRepositoryError('INVALID_PROJECTION', `Projection field ${key} must be a safe integer between ${minimum} and ${maximum}.`)
  return candidate
}

const enumAt = <T extends string>(value: Record<string, unknown>, key: string, allowed: readonly T[]): T => {
  const candidate = stringAt(value, key)
  if (!allowed.includes(candidate as T)) throw new OperationsRepositoryError('INVALID_PROJECTION', `Projection field ${key} has an unsupported value.`)
  return candidate as T
}

const arrayOf = <T,>(value: unknown, parse: ProjectionParser<T>): T[] => {
  if (!Array.isArray(value)) throw new OperationsRepositoryError('INVALID_PROJECTION', 'The server response must be an array projection.')
  return value.map(parse)
}

const parseDashboard: ProjectionParser<DashboardData> = (value) => {
  const record = asRecord(value)
  const metrics = arrayOf(record.metrics, (item): DashboardMetric => {
    const itemRecord = asRecord(item)
    return { label: stringAt(itemRecord, 'label'), value: stringAt(itemRecord, 'value'), suffix: stringAt(itemRecord, 'suffix'), trend: stringAt(itemRecord, 'trend'), tone: enumAt(itemRecord, 'tone', ['orange', 'purple', 'green', 'blue']), icon: enumAt(itemRecord, 'icon', ['repair', 'check', 'money', 'device']) }
  })
  const attention = arrayOf(record.attention, (item): DashboardAttention => {
    const itemRecord = asRecord(item)
    return { icon: enumAt(itemRecord, 'icon', ['repair', 'check', 'device']), color: enumAt(itemRecord, 'color', ['orange', 'purple', 'blue']), title: stringAt(itemRecord, 'title'), description: stringAt(itemRecord, 'description'), time: stringAt(itemRecord, 'time'), action: stringAt(itemRecord, 'action'), destination: enumAt(itemRecord, 'destination', ['repairs', 'inspections', 'devices']) }
  })
  const weeklyBars = arrayOf(record.weeklyBars, (item): DashboardBar => {
    const itemRecord = asRecord(item)
    const active = itemRecord.active
    const muted = itemRecord.muted
    if (active !== undefined && typeof active !== 'boolean') throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field active must be boolean.')
    if (muted !== undefined && typeof muted !== 'boolean') throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field muted must be boolean.')
    return { day: stringAt(itemRecord, 'day'), value: numberAt(itemRecord, 'value'), ...optional('active', active), ...optional('muted', muted) }
  })
  return { metrics, attention, weeklyBars, weeklyChange: stringAt(record, 'weeklyChange') }
}

const parseUsers: ProjectionParser<UserRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const code = stringAt(record, 'code')
  const guardianRecord = record.guardian === undefined || record.guardian === null ? null : asRecord(record.guardian)
  return {
    userId: typeof record.userId === 'string' && record.userId ? record.userId : `person:${code}`,
    name: stringAt(record, 'name'), code,
    guardian: guardianRecord ? { name: stringAt(guardianRecord, 'name'), relationship: stringAt(guardianRecord, 'relationship'), contact: stringAt(guardianRecord, 'contact') } : null,
    device: stringAt(record, 'device'), status: stringAt(record, 'status'), last: stringAt(record, 'last'),
    color: enumAt(record, 'color', ['peach', 'blue', 'lilac', 'mint', 'yellow']),
    recipientType: typeof record.recipientType === 'string' ? record.recipientType : '지원구분 미확인',
    district: typeof record.district === 'string' ? record.district : '지역 미확인',
    contact: typeof record.contact === 'string' ? record.contact : '연락처 미확인',
    registeredAt: typeof record.registeredAt === 'string' ? record.registeredAt : stringAt(record, 'last'),
    deviceCount: typeof record.deviceCount === 'number' ? record.deviceCount : record.device === '미배정' ? 0 : 1,
    repairCount: typeof record.repairCount === 'number' ? record.repairCount : 0,
    inspectionCount: typeof record.inspectionCount === 'number' ? record.inspectionCount : 0,
    lastRepair: typeof record.lastRepair === 'string' ? record.lastRepair : '기록 없음',
    lastInspection: typeof record.lastInspection === 'string' ? record.lastInspection : '기록 없음',
    mobilityStatus: typeof record.mobilityStatus === 'string' ? record.mobilityStatus : '수집 전',
    authStatus: typeof record.authStatus === 'string' ? record.authStatus : '확인 필요',
  }
})

const parseDeviceTimeline: ProjectionParser<DeviceTimelineItem[]> = (value) => arrayOf(value, (item) => {
  const timeline = asRecord(item)
  return {
    id: stringAt(timeline, 'id'),
    date: stringAt(timeline, 'date'),
    title: stringAt(timeline, 'title'),
    detail: stringAt(timeline, 'detail'),
    tone: enumAt(timeline, 'tone', ['success', 'warning', 'info']),
  }
})

const parseDevices: ProjectionParser<DeviceRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const id = stringAt(record, 'id')
  const user = stringAt(record, 'user')
  return { deviceId: typeof record.deviceId === 'string' && record.deviceId ? record.deviceId : `device:${id}`, userId: typeof record.userId === 'string' && record.userId ? record.userId : `person:${user}`, id, user, model: stringAt(record, 'model'), health: stringAt(record, 'health'), battery: stringAt(record, 'battery'), mileage: stringAt(record, 'mileage'), inspection: stringAt(record, 'inspection'), state: stringAt(record, 'state'), timeline: parseDeviceTimeline(record.timeline) }
})

const parseRepairs: ProjectionParser<RepairRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const workItems = record.workItems === undefined ? [] : arrayOf(record.workItems, (candidate) => { const work = asRecord(candidate); return { categoryCode: stringAt(work, 'categoryCode'), categoryLabel: stringAt(work, 'categoryLabel'), actionCode: stringAt(work, 'actionCode'), actionLabel: stringAt(work, 'actionLabel'), quantity: integerAt(work, 'quantity', 1, 20), lineAmountKrw: integerAt(work, 'lineAmountKrw', 0) } })
  if (workItems.length > 20) throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field workItems exceeds the bounded item count.')
  const context = record.subsidyContext === null ? null : asRecord(record.subsidyContext)
  const decisionId = context && context.decisionId !== undefined ? stringAt(context, 'decisionId') : undefined
  const billedAmountKrw = record.billedAmountKrw
  if (billedAmountKrw !== null && (typeof billedAmountKrw !== 'number' || !Number.isSafeInteger(billedAmountKrw) || billedAmountKrw < 0)) throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field billedAmountKrw must be a non-negative integer or null.')
  if (typeof record.publicFundingInvolved !== 'boolean') throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field publicFundingInvolved must be boolean.')
  const user = stringAt(record, 'user')
  const device = stringAt(record, 'device')
  if (record.historical !== undefined && typeof record.historical !== 'boolean') throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field historical must be boolean.')
  return { id: stringAt(record, 'id'), userId: typeof record.userId === 'string' && record.userId ? record.userId : `person:${user}`, deviceId: typeof record.deviceId === 'string' && record.deviceId ? record.deviceId : `device:${device}`, serviceInstitutionId: typeof record.serviceInstitutionId === 'string' ? record.serviceInstitutionId : null, repairerId: typeof record.repairerId === 'string' ? record.repairerId : null, user, device, issue: stringAt(record, 'issue'), request: stringAt(record, 'request'), partner: stringAt(record, 'partner'), amount: stringAt(record, 'amount'), workItems, stage: enumAt(record, 'stage', ['new', 'assigned', 'submitted', 'verified']), domainStatus: enumAt(record, 'domainStatus', ['requested', 'under_review', 'assigned', 'scheduled', 'in_progress', 'repairer_submitted', 'needs_correction', 'center_verified', 'completed', 'reopened', 'rejected', 'cancelled']), priority: enumAt(record, 'priority', ['높음', '보통', '낮음']), revision: integerAt(record, 'revision', 1), publicFundingInvolved: record.publicFundingInvolved, billedAmountKrw, subsidyContext: context ? { accountId: stringAt(context, 'accountId'), personId: stringAt(context, 'personId'), policyVersionId: stringAt(context, 'policyVersionId'), ...optional('decisionId', decisionId), reservedAmountKrw: integerAt(context, 'reservedAmountKrw', 0), executedAmountKrw: integerAt(context, 'executedAmountKrw', 0), executionState: enumAt(context, 'executionState', ['verification_required', 'execution_pending', 'executed']) } : null, ...(record.historical === true ? { historical: true } : {}) }
})

const parseLedger: ProjectionParser<LedgerEntry[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const transactionType = enumAt(record, 'transactionType', ['allocation', 'reservation', 'execution', 'release', 'adjustment', 'reversal'])
  const amountKrw = integerAt(record, 'amountKrw', transactionType === 'adjustment' ? -Number.MAX_SAFE_INTEGER : 1)
  if (amountKrw === 0) throw new OperationsRepositoryError('INVALID_PROJECTION', 'Projection field amountKrw must not be zero.')
  return { transactionId: stringAt(record, 'transactionId'), transactionType, date: stringAt(record, 'date'), id: stringAt(record, 'id'), user: stringAt(record, 'user'), item: stringAt(record, 'item'), amount: stringAt(record, 'amount'), amountKrw, state: enumAt(record, 'state', ['예약', '집행 완료', '예약 취소']), actor: stringAt(record, 'actor') }
})

const parseInspections: ProjectionParser<InspectionRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const user = stringAt(record, 'user')
  const device = stringAt(record, 'device')
  return { id: typeof record.id === 'string' && record.id ? record.id : `inspection:${device}`, userId: typeof record.userId === 'string' && record.userId ? record.userId : `person:${user}`, deviceId: typeof record.deviceId === 'string' && record.deviceId ? record.deviceId : `device:${device}`, user, device, due: stringAt(record, 'due'), source: typeof record.source === 'string' ? record.source : '기관 점검 기록', reason: stringAt(record, 'reason'), status: typeof record.status === 'string' ? record.status : stringAt(record, 'score'), tone: record.tone === undefined ? 'info' : enumAt(record, 'tone', ['success', 'warning', 'info', 'muted']), evidence: record.evidence === undefined ? [stringAt(record, 'reason')] : arrayOf(record.evidence, (evidence) => { if (typeof evidence !== 'string') throw new OperationsRepositoryError('INVALID_PROJECTION', 'Inspection evidence must be text.'); return evidence }), missing: typeof record.missing === 'string' ? record.missing : '추가 현장 확인', action: typeof record.action === 'string' ? record.action : '점검 기록 확인', score: stringAt(record, 'score'), confidence: stringAt(record, 'confidence') }
})

const parsePartners: ProjectionParser<PartnerRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  const name = stringAt(record, 'name')
  const repairers = record.repairers === undefined ? [] : arrayOf(record.repairers, (repairer) => { const member = asRecord(repairer); return { repairerId: stringAt(member, 'repairerId'), name: stringAt(member, 'name'), role: stringAt(member, 'role') } })
  return { institutionId: typeof record.institutionId === 'string' && record.institutionId ? record.institutionId : `institution:${name}`, name, contact: stringAt(record, 'contact'), repairers, active: stringAt(record, 'active'), completed: stringAt(record, 'completed'), sla: stringAt(record, 'sla'), tone: enumAt(record, 'tone', ['success', 'warning']) }
})

const parseReports: ProjectionParser<ReportRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  return { title: stringAt(record, 'title'), type: stringAt(record, 'type'), date: stringAt(record, 'date'), state: stringAt(record, 'state'), facts: stringAt(record, 'facts') }
})

const parseServices: ProjectionParser<ServiceStatusRecord[]> = (value) => arrayOf(value, (item) => {
  const record = asRecord(item)
  return { name: stringAt(record, 'name'), detail: stringAt(record, 'detail'), value: stringAt(record, 'value'), status: stringAt(record, 'status'), tone: enumAt(record, 'tone', ['success', 'warning']) }
})

const parseCommandReceipt: ProjectionParser<CommandReceipt> = (value) => {
  const record = asRecord(value, 'INVALID_COMMAND_RESULT')
  const commandType = enumAt(record, 'commandType', ['create_repair_request', 'transition_repair_request', 'append_subsidy_transaction'] as const)
  const status = record.status
  const revision = record.revision
  const transactionId = record.transactionId
  const idempotent = record.idempotent
  if (status !== undefined && !['requested', 'under_review', 'assigned', 'scheduled', 'in_progress', 'repairer_submitted', 'needs_correction', 'center_verified', 'completed', 'reopened', 'rejected', 'cancelled'].includes(String(status))) throw new OperationsRepositoryError('INVALID_COMMAND_RESULT', 'Command response status is unsupported.')
  if (revision !== undefined && (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)) throw new OperationsRepositoryError('INVALID_COMMAND_RESULT', 'Command response revision is invalid.')
  if (transactionId !== undefined && typeof transactionId !== 'string') throw new OperationsRepositoryError('INVALID_COMMAND_RESULT', 'Command response transactionId is invalid.')
  if (idempotent !== undefined && typeof idempotent !== 'boolean') throw new OperationsRepositoryError('INVALID_COMMAND_RESULT', 'Command response idempotent is invalid.')
  return { commandType, tenantId: stringAt(record, 'tenantId'), resourceId: stringAt(record, 'resourceId'), eventId: stringAt(record, 'eventId'), ...optional('status', status as DomainRepairStatus | undefined), ...optional('revision', revision as number | undefined), ...optional('transactionId', transactionId as string | undefined), ...optional('idempotent', idempotent as boolean | undefined) }
}

/**
 * Production adapter for server-owned read projections and Domain Command HTTP
 * functions. A non-2xx response, invalid DTO, missing token, or network error
 * is an explicit failure; it never substitutes synthetic data.
 */
export class FirebaseOperationsRepository implements ProductOperationsRepository {
  readonly researchAnalysisSource = 'managed' as const
  constructor(private readonly dependencies?: FirebaseOperationsRepositoryDependencies) {}

  async loadResearchAnalysis(): Promise<unknown> {
    const config = this.configuration('loadResearchAnalysis')
    const endpoint = this.endpoints(config, 'loadResearchAnalysis').projections.research_analysis
    if (!endpoint) return null
    return this.request(endpoint, 'GET', undefined, (value) => value, 'loadResearchAnalysis', undefined, true, true)
  }

  loadDashboard() { return this.read('loadDashboard', 'dashboard', parseDashboard) }
  listUsers() { return this.read('listUsers', 'users', parseUsers) }
  listDevices() { return this.read('listDevices', 'devices', parseDevices) }
  listRepairs() { return this.read('listRepairs', 'repairs', parseRepairs) }
  listLedger() { return this.read('listLedger', 'ledger', parseLedger) }
  listInspections() { return this.read('listInspections', 'inspections', parseInspections) }
  listPartners() { return this.read('listPartners', 'partners', parsePartners) }
  listReports() { return this.read('listReports', 'reports', parseReports) }
  listServices() { return this.read('listServices', 'services', parseServices) }

  async advanceRepair(_command: RepairAdvanceCommand): Promise<RepairTransitionResult> {
    throw new OperationsRepositoryError('INVALID_COMMAND', 'The production console must collect an explicit target status, current revision, and any required assignment or subsidy fields before it transitions a repair.')
  }

  async transitionRepair(command: RepairTransitionCommand): Promise<CommandReceipt> {
    const body: Record<string, unknown> = {
      repairRequestId: command.repairRequestId,
      expectedRevision: command.expectedRevision,
      toStatus: command.toStatus,
      ...optional('note', command.note),
    }
    if (command.toStatus === 'assigned') {
      body.repairStationId = command.repairStationId
      body.repairerFirebaseUid = command.repairerFirebaseUid
    }
    if (command.toStatus === 'center_verified') {
      body.subsidyDecisionId = command.subsidyDecisionId
      if (command.subsidyAccountId !== undefined) body.subsidyAccountId = command.subsidyAccountId
    }
    return this.command('transitionRepairRequest', body)
  }

  async appendSubsidyTransaction(command: SubsidyCommand): Promise<CommandReceipt> {
    return this.command('appendSubsidyTransaction', {
      accountId: command.accountId,
      personId: command.personId,
      policyVersionId: command.policyVersionId,
      transactionType: command.transactionType,
      amountKrw: command.amountKrw,
      reasonCode: command.reasonCode,
      ...optional('workOrderId', command.workOrderId),
      ...optional('reversesTransactionId', command.reversesTransactionId),
      ...optional('note', command.note),
    })
  }

  private configuration(operation: string): FirebaseOperationsRepositoryDependencies {
    if (!this.dependencies) throw new NotConfiguredError(operation)
    return this.dependencies
  }

  private async read<T>(operation: string, projection: keyof OperationsApiEndpoints['projections'], parse: ProjectionParser<T>): Promise<T> {
    const config = this.configuration(operation)
    const endpoints = this.endpoints(config, operation)
    const endpoint = endpoints.projections[projection]
    if (!endpoint) throw new NotConfiguredError(operation)
    return this.request<T>(endpoint, 'GET', undefined, parse, operation, undefined, true)
  }

  private async command(endpoint: 'transitionRepairRequest' | 'appendSubsidyTransaction', body: Record<string, unknown>): Promise<CommandReceipt> {
    const config = this.configuration(endpoint)
    const endpoints = this.endpoints(config, endpoint)
    const receipt = await this.request(endpoints[endpoint], 'POST', { tenantId: config.tokens.tenantId, ...body }, parseCommandReceipt, endpoint, this.idempotencyKey(config))
    if (receipt.tenantId !== config.tokens.tenantId) throw new OperationsRepositoryError('TENANT_SCOPE_MISMATCH', 'The command response does not match the selected institution.', 502)
    return receipt
  }

  private endpoints(config: FirebaseOperationsRepositoryDependencies, operation: string): OperationsApiEndpoints {
    if (config.endpoints) return config.endpoints
    if (config.baseUrl) return createOperationsApiEndpoints({ baseUrl: config.baseUrl, commandBaseUrl: config.commandBaseUrl })
    throw new NotConfiguredError(operation)
  }

  private async request<T>(url: string, method: 'GET' | 'POST', body: Record<string, unknown> | undefined, parse: ProjectionParser<T>, operation: string, idempotencyKey?: string, requireTenantBinding = false, bypassCache = false): Promise<T> {
    if (!url) throw new NotConfiguredError(operation)
    const config = this.configuration(operation)
    const [idToken, appCheckToken] = await Promise.all([config.tokens.getIdToken(), config.tokens.getAppCheckToken()])
    if (!idToken) throw new OperationsRepositoryError('AUTH_REQUIRED', 'A Firebase ID token is required before accessing operations data.', 401)
    if (!appCheckToken) throw new OperationsRepositoryError('APP_CHECK_REQUIRED', 'A Firebase App Check token is required before accessing operations data.', 401)
    const headers: Record<string, string> = { Authorization: `Bearer ${idToken}`, 'X-Firebase-AppCheck': appCheckToken, 'X-Tenant-Id': config.tokens.tenantId, Accept: 'application/json' }
    if (body) headers['Content-Type'] = 'application/json'
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
    let response: Response
    try {
      response = await (config.fetch ?? globalThis.fetch)(url, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}), ...(bypassCache ? { cache: 'no-store' as const } : {}) })
    } catch {
      throw new OperationsRepositoryError('NETWORK_FAILURE', `The ${operation} request could not reach the operations API.`)
    }
    const payload = await response.json().catch(() => undefined)
    if (!response.ok) {
      const error = payload && typeof payload === 'object' && 'error' in payload ? (payload as { error?: unknown }).error : undefined
      const errorRecord = error && typeof error === 'object' ? error as Record<string, unknown> : undefined
      const code = typeof errorRecord?.code === 'string' ? errorRecord.code : 'REQUEST_REJECTED'
      const message = typeof errorRecord?.message === 'string' ? errorRecord.message : `The ${operation} request was rejected.`
      throw new OperationsRepositoryError(code, message, response.status)
    }
    if (requireTenantBinding && response.headers.get('X-Tenant-Id') !== config.tokens.tenantId) {
      throw new OperationsRepositoryError('TENANT_SCOPE_MISMATCH', 'The projection response does not match the selected institution.', 502)
    }
    return parse(payload)
  }

  private idempotencyKey(config: FirebaseOperationsRepositoryDependencies): string {
    const key = config.createIdempotencyKey?.() ?? globalThis.crypto?.randomUUID?.()
    if (!key || typeof key !== 'string') throw new OperationsRepositoryError('NOT_CONFIGURED', 'A cryptographically unique idempotency key provider is required for operations commands.')
    return key
  }
}

export class LocalFirebaseOperationsRepository implements ProductOperationsRepository {
  readonly researchAnalysisSource = 'managed' as const
  private snapshotRequest?: Promise<Record<string, unknown>>
  async loadResearchAnalysis(): Promise<unknown> {
    // A legacy/local snapshot without the managed validity DTO is unavailable,
    // never a reason to restore the old static research evidence.
    return (await this.snapshot(true)).research_analysis ?? null
  }

  loadDashboard() { return this.read('dashboard', parseDashboard) }
  listUsers() { return this.read('users', parseUsers) }
  listDevices() { return this.read('devices', parseDevices) }
  listRepairs() { return this.read('repairs', parseRepairs) }
  listLedger() { return this.read('ledger', parseLedger) }
  listInspections() { return this.read('inspections', parseInspections) }
  listPartners() { return this.read('partners', parsePartners) }
  listReports() { return this.read('reports', parseReports) }
  listServices() { return this.read('services', parseServices) }

  async advanceRepair(): Promise<RepairTransitionResult> {
    throw new OperationsRepositoryError('INVALID_COMMAND', '기존 Firebase 데이터 연결은 현재 읽기 전용입니다.')
  }

  async transitionRepair(): Promise<CommandReceipt> {
    throw new OperationsRepositoryError('INVALID_COMMAND', '기존 Firebase 데이터 연결은 현재 읽기 전용입니다.')
  }

  async appendSubsidyTransaction(): Promise<CommandReceipt> {
    throw new OperationsRepositoryError('INVALID_COMMAND', '기존 Firebase 데이터에는 지원금 불변 원장이 없어 쓰기 작업을 사용할 수 없습니다.')
  }

  private async read<T>(key: string, parse: ProjectionParser<T>): Promise<T> {
    const snapshot = await this.snapshot()
    if (!(key in snapshot)) throw new OperationsRepositoryError('INVALID_PROJECTION', `Firebase console projection is missing ${key}.`)
    return parse(snapshot[key])
  }

  private async snapshot(refresh = false): Promise<Record<string, unknown>> {
    if (refresh) this.snapshotRequest = undefined
    this.snapshotRequest ??= fetch('/api/local-firebase-snapshot', { headers: { Accept: 'application/json' }, ...(refresh ? { cache: 'no-store' as const } : {}) })
      .then(async (response) => {
        if (!response.ok) throw new OperationsRepositoryError('REQUEST_REJECTED', 'Firebase 데이터를 불러오지 못했습니다.', response.status)
        const value: unknown = await response.json()
        return asRecord(value)
      })
      .catch((error) => {
        this.snapshotRequest = undefined
        throw error
      })
    return this.snapshotRequest
  }
}

export type ProductOperationsRepositorySource = 'demo' | 'firebase' | 'local-firebase'

/**
 * Demo remains opt-in by composition, never as an error fallback. When the
 * production source is selected, missing HTTP/token configuration stays a
 * visible `NOT_CONFIGURED` error rather than exposing synthetic records.
 */
export const createProductOperationsRepository = (
  source: ProductOperationsRepositorySource = 'demo',
  dependencies?: FirebaseOperationsRepositoryDependencies,
): ProductOperationsRepository => source === 'firebase'
  ? new FirebaseOperationsRepository(dependencies)
  : source === 'local-firebase'
    ? new LocalFirebaseOperationsRepository()
    : new DemoOperationsRepository()
