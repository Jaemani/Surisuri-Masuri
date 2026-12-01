import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'

import { buildCanonicalConsoleSnapshot } from './firebaseCanonicalConsoleProjection'

type SourceDocument = Record<string, unknown> & { docId: string }

const readCollection = async (db: Firestore, name: string): Promise<SourceDocument[]> =>
  (await db.collection(name).get()).docs.map((doc: QueryDocumentSnapshot) => ({ ...doc.data(), docId: doc.id }))

const text = (value: unknown, fallback = '') => typeof value === 'string' && value.trim() ? value.trim() : fallback
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0
const bool = (value: unknown) => value === true
const list = (value: unknown) => Array.isArray(value) ? value : []

const dateValue = (value: unknown): Date | null => {
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') return value.toDate()
  const parsed = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null
}

const dateLabel = (value: unknown, fallback = '기록 없음') => {
  const date = dateValue(value)
  if (!date) return text(value, fallback)
  return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date).replace(/\s/g, '')
}

const issueLabels: Record<string, string> = {
  motorNoise: '모터 소음',
  abnormalSpeed: '속도 이상',
  batteryBlinking: '배터리 표시 이상',
  chargingNotStart: '충전 시작 불가',
  breakDelay: '제동 지연',
  breakPadIssue: '브레이크 패드',
  tubePunctureFrequent: '튜브 펑크',
  tireWearFrequent: '타이어 마모',
  batteryDischargeFast: '배터리 급방전',
  incompleteCharging: '충전 불완전',
  seatUnstable: '시트 흔들림',
  seatCoverIssue: '시트 커버',
  footRestLoose: '발판 풀림',
  antislipWorn: '미끄럼 방지 마모',
  frameNoise: '프레임 소음',
  frameCrack: '프레임 균열',
}

const activeIssues = (check: SourceDocument | undefined) =>
  check ? Object.entries(issueLabels).filter(([key]) => bool(check[key])).map(([, label]) => label) : []

const categoryLabel = (value: unknown) => {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return text(record.label, text(record.name, text(record.category, '기타')))
  }
  return '기타'
}

export async function buildFirebaseConsoleSnapshot(db: Firestore, canonicalTenantId?: string) {
  if (canonicalTenantId) {
    const canonical = await buildCanonicalConsoleSnapshot(db, canonicalTenantId)
    if (canonical) return canonical
    throw new Error('CANONICAL_TENANT_UNAVAILABLE')
  }
  return buildLegacyFirebaseConsoleSnapshot(db)
}

async function buildLegacyFirebaseConsoleSnapshot(db: Firestore) {
  const [userDocs, vehicleDocs, repairDocs, checkDocs, guardianDocs, stationDocs, reportDocs] = await Promise.all([
    readCollection(db, 'users'),
    readCollection(db, 'vehicles'),
    readCollection(db, 'repairs'),
    readCollection(db, 'selfChecks'),
    readCollection(db, 'guardians'),
    readCollection(db, 'repairStationsLegacy'),
    readCollection(db, 'user_welfare_reports'),
  ])

  const userById = new Map(userDocs.map((user) => [user.docId, user]))
  const vehicleByDocId = new Map(vehicleDocs.map((vehicle) => [vehicle.docId, vehicle]))
  const vehicleByBusinessId = new Map(vehicleDocs.map((vehicle) => [text(vehicle.vehicleId), vehicle]))
  const stationByCode = new Map(stationDocs.map((station) => [text(station.code), station]))
  const vehiclesByUser = new Map<string, SourceDocument[]>()
  for (const vehicle of vehicleDocs) {
    const ownerId = text(vehicle.userId)
    if (!ownerId) continue
    const owned = vehiclesByUser.get(ownerId) ?? []
    owned.push(vehicle)
    vehiclesByUser.set(ownerId, owned)
  }

  const checksByVehicle = new Map<string, SourceDocument[]>()
  for (const check of checkDocs) {
    const vehicle = vehicleByDocId.get(text(check.vehicleId)) ?? vehicleByBusinessId.get(text(check.vehicleId))
    if (!vehicle) continue
    const checks = checksByVehicle.get(vehicle.docId) ?? []
    checks.push(check)
    checksByVehicle.set(vehicle.docId, checks)
  }

  const repairsByVehicle = new Map<string, SourceDocument[]>()
  for (const repair of repairDocs) {
    const vehicle = vehicleByDocId.get(text(repair.vehicleId)) ?? vehicleByBusinessId.get(text(repair.vehicleId))
    if (!vehicle) continue
    const repairs = repairsByVehicle.get(vehicle.docId) ?? []
    repairs.push(repair)
    repairsByVehicle.set(vehicle.docId, repairs)
  }

  const colors = ['peach', 'blue', 'lilac', 'mint', 'yellow']
  const users = userDocs.map((user, index) => {
    const vehicles = vehiclesByUser.get(user.docId) ?? []
    const latest = vehicles.map((vehicle) => dateValue(vehicle.updatedAt)).filter((date): date is Date => Boolean(date)).sort((a, b) => b.getTime() - a.getTime())[0]
    return {
      userId: user.docId,
      name: text(user.name, '이름 미등록'),
      code: user.docId,
      guardian: null,
      device: vehicles.length ? text(vehicles[0].vehicleId, vehicles[0].docId) : '미배정',
      status: vehicles.length ? '정상' : '기기 미배정',
      last: dateLabel(latest ?? user.updatedAt),
      color: colors[index % colors.length],
    }
  })

  const devices = vehicleDocs.map((vehicle) => {
    const owner = userById.get(text(vehicle.userId))
    const checks = (checksByVehicle.get(vehicle.docId) ?? []).sort((a, b) => (dateValue(b.createdAt)?.getTime() ?? 0) - (dateValue(a.createdAt)?.getTime() ?? 0))
    const repairs = (repairsByVehicle.get(vehicle.docId) ?? []).sort((a, b) => (dateValue(b.repairedAt)?.getTime() ?? 0) - (dateValue(a.repairedAt)?.getTime() ?? 0))
    const issues = activeIssues(checks[0])
    const timeline = [
      ...repairs.slice(0, 4).map((repair) => ({ id: repair.docId, date: dateLabel(repair.repairedAt), title: '수리 기록', detail: list(repair.repairCategories).map(categoryLabel).filter(Boolean).join(', ') || text(repair.memo, '수리 내역'), tone: 'success' })),
      ...checks.slice(0, 2).map((check) => {
        const checkIssues = activeIssues(check)
        return { id: check.docId, date: dateLabel(check.createdAt), title: checkIssues.length ? '자가점검 확인 필요' : '자가점검 완료', detail: checkIssues.join(', ') || '이상 항목 없음', tone: checkIssues.length ? 'warning' : 'info' }
      }),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
    return {
      deviceId: vehicle.docId,
      userId: owner?.docId ?? `unassigned:${vehicle.docId}`,
      id: text(vehicle.vehicleId, vehicle.docId),
      user: text(owner?.name, '미배정'),
      model: text(vehicle.model, '모델 미등록'),
      health: issues.length ? '점검 권장' : checks.length ? '양호' : '점검 기록 없음',
      battery: '—',
      mileage: '—',
      inspection: checks[0] ? dateLabel(checks[0].createdAt) : '미등록',
      state: issues.length ? '주의' : owner ? '정상' : '대기',
      timeline,
    }
  })

  const repairs = repairDocs
    .slice()
    .sort((a, b) => (dateValue(b.repairedAt)?.getTime() ?? 0) - (dateValue(a.repairedAt)?.getTime() ?? 0))
    .map((repair) => {
      const vehicle = vehicleByDocId.get(text(repair.vehicleId)) ?? vehicleByBusinessId.get(text(repair.vehicleId))
      const owner = vehicle ? userById.get(text(vehicle.userId)) : undefined
      const station = stationByCode.get(text(repair.repairStationCode))
      const categories = list(repair.repairCategories).map(categoryLabel).filter(Boolean)
      const amount = number(repair.billingPrice)
      return {
        id: repair.docId,
        userId: owner?.docId ?? `unassigned:${vehicle?.docId ?? repair.docId}`,
        deviceId: vehicle?.docId ?? `missing:${text(repair.vehicleId, repair.docId)}`,
        serviceInstitutionId: station?.docId ?? null,
        repairerId: station ? `repairer:${station.docId}:${text(repair.repairer, '미등록')}` : null,
        user: text(owner?.name, '미배정 이용자'),
        device: text(vehicle?.vehicleId, text(repair.vehicleId, '기기 미등록')),
        issue: categories.join(', ') || text(repair.memo, '수리 내역'),
        request: dateLabel(repair.repairedAt),
        partner: text(repair.repairStationLabel, text(station?.label, '수리기관 미등록')),
        amount: `₩${amount.toLocaleString('ko-KR')}`,
        workItems: categories.map((label, index) => ({ categoryCode: `legacy-${index + 1}`, categoryLabel: label, actionCode: 'repair', actionLabel: '수리', quantity: 1, lineAmountKrw: index === 0 ? amount : 0 })),
        stage: 'verified',
        domainStatus: 'completed',
        priority: bool(repair.isAccident) ? '높음' : '보통',
        revision: 1,
        publicFundingInvolved: false,
        billedAmountKrw: amount,
        subsidyContext: null,
      }
    })

  const inspections = checkDocs.map((check) => {
    const vehicle = vehicleByDocId.get(text(check.vehicleId)) ?? vehicleByBusinessId.get(text(check.vehicleId))
    const owner = vehicle ? userById.get(text(vehicle.userId)) : undefined
    const issues = activeIssues(check)
    return {
      id: check.docId,
      repairId: null,
      userId: owner?.docId ?? `unassigned:${vehicle?.docId ?? check.docId}`,
      deviceId: vehicle?.docId ?? `missing:${text(check.vehicleId, check.docId)}`,
      user: text(owner?.name, '미배정 이용자'),
      device: text(vehicle?.vehicleId, text(check.vehicleId, '기기 미등록')),
      due: dateLabel(check.createdAt),
      source: '이용자 자가점검',
      reason: issues.join(', ') || '이상 항목 없음',
      status: issues.length ? '확인 필요' : '점검 완료',
      tone: issues.length ? 'warning' : 'success',
      evidence: issues.length ? issues.map((issue) => `자가점검 응답 · ${issue}`) : ['자가점검 이상 응답 없음'],
      missing: issues.length ? '수리 담당자 현장 확인' : '없음',
      action: issues.length ? '수리 요청 검토' : '현재 일정 유지',
      score: issues.length ? '주의' : '양호',
      confidence: '자가점검 응답',
    }
  })

  const repairersByStation = new Map<string, Set<string>>()
  for (const repair of repairDocs) {
    const code = text(repair.repairStationCode)
    const repairer = text(repair.repairer)
    if (!code || !repairer) continue
    const repairers = repairersByStation.get(code) ?? new Set<string>()
    repairers.add(repairer)
    repairersByStation.set(code, repairers)
  }

  const partners = stationDocs.map((station) => {
    const code = text(station.code)
    const stationRepairs = repairDocs.filter((repair) => text(repair.repairStationCode) === code)
    const repairerNames = [...(repairersByStation.get(code) ?? new Set<string>())]
    return {
      institutionId: station.docId,
      name: text(station.label, code || '기관명 미등록'),
      contact: text(station.telephone, '연락처 미등록'),
      repairers: repairerNames.map((name) => ({ repairerId: `repairer:${station.docId}:${name}`, name, role: '수리 담당자' })),
      active: '0건',
      completed: `${stationRepairs.length}건`,
      sla: '—',
      tone: text(station.state).toLowerCase() === 'disabled' ? 'warning' : 'success',
    }
  })

  const totalRepairKrw = repairDocs.reduce((sum, repair) => sum + number(repair.billingPrice), 0)
  const weeklyLabels = ['월', '화', '수', '목', '금', '토', '일']
  const weekdayRepairCounts = Array.from({ length: 7 }, () => 0)
  for (const repair of repairDocs) {
    const date = dateValue(repair.repairedAt)
    if (date) weekdayRepairCounts[(date.getDay() + 6) % 7] += 1
  }
  const busiestDay = weekdayRepairCounts.indexOf(Math.max(...weekdayRepairCounts))
  const dashboard = {
    metrics: [
      { label: '누적 수리 기록', value: String(repairs.length), suffix: '건', trend: `등록 이용자 ${users.length}명`, tone: 'orange', icon: 'repair' },
      { label: '자가점검 기록', value: String(inspections.length), suffix: '건', trend: `확인 필요 ${inspections.filter((inspection) => inspection.tone === 'warning').length}건`, tone: 'purple', icon: 'check' },
      { label: '누적 수리비', value: `₩${totalRepairKrw.toLocaleString('ko-KR')}`, suffix: '', trend: `수리 기록 ${repairs.length}건`, tone: 'green', icon: 'money' },
      { label: '등록 기기', value: String(devices.length), suffix: '대', trend: `이용자 연결 ${vehicleDocs.filter((vehicle) => userById.has(text(vehicle.userId))).length}대`, tone: 'blue', icon: 'device' },
    ],
    attention: [
      { icon: 'check', color: 'purple', title: `자가점검 확인 ${inspections.filter((inspection) => inspection.tone === 'warning').length}건`, description: '이상 응답이 기록된 기기를 확인하세요', time: '최근 기록', action: '점검 보기', destination: 'inspections' },
      { icon: 'device', color: 'blue', title: `미배정 기기 ${devices.filter((device) => device.user === '미배정').length}대`, description: '이용자 연결 정보가 없는 기기입니다', time: '데이터 확인', action: '기기 보기', destination: 'devices' },
      { icon: 'repair', color: 'orange', title: `누적 수리 기록 ${repairs.length}건`, description: '기존 수리 내역과 비용을 확인하세요', time: '전체 기간', action: '수리 보기', destination: 'repairs' },
    ],
    weeklyBars: weeklyLabels.map((day, index) => ({ day, value: weekdayRepairCounts[index], active: index === busiestDay })),
    weeklyChange: '전체 기간',
  }

  return {
    dashboard,
    users,
    devices,
    repairs,
    ledger: [],
    inspections,
    partners,
    reports: reportDocs.map((report) => ({ title: `이용자 복지 보고서 · ${text(report.userId, report.docId).slice(0, 8)}`, type: '복지 분석', date: dateLabel(report.updatedAt ?? report.createdAt), state: '작성 완료', facts: String(list((report.metadata as Record<string, unknown> | undefined)?.evidenceIds).length) })),
    services: [
      { name: 'Firebase 데이터', detail: 'Firestore 읽기 projection', value: '연결됨', status: '정상', tone: 'success' },
      { name: '이용자·기기 연결', detail: `${vehicleDocs.filter((vehicle) => userById.has(text(vehicle.userId))).length}/${vehicleDocs.length}대 연결`, value: `${vehicleDocs.length}대`, status: '확인 필요', tone: 'warning' },
      { name: 'GPS 수집', detail: 'GPS 원본 컬렉션 미생성', value: '미연결', status: '확인 필요', tone: 'warning' },
    ],
    source: {
      projectId: 'soo-ri',
      collectionCounts: {
        users: userDocs.length,
        vehicles: vehicleDocs.length,
        repairs: repairDocs.length,
        selfChecks: checkDocs.length,
        guardians: guardianDocs.length,
        repairStations: stationDocs.length,
      },
    },
  }
}
