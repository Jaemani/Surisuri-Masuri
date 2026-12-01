import type { DocumentData, Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'

type Doc = DocumentData & { sourceDocId: string }
const docs = (snapshot: { docs: QueryDocumentSnapshot[] }): Doc[] => snapshot.docs.map((doc) => ({ ...doc.data(), sourceDocId: doc.id }))
const text = (value: unknown, fallback = '') => typeof value === 'string' && value.trim() ? value.trim() : fallback
const amount = (value: unknown): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
const list = (value: unknown) => Array.isArray(value) ? value : []
const date = (value: unknown): Date | null => {
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') return value.toDate()
  const parsed = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null
}
const dateLabel = (value: unknown, fallback = '기록 없음') => {
  const parsed = date(value)
  return parsed ? new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed).replace(/\s/g, '') : fallback
}
const publicDeviceCode = (value: unknown) => {
  const code = text(value)
  return /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(code) || !code ? '기기 코드 미등록' : code
}

const categoryLabels: Record<string, string> = {
  wheel_tire: '바퀴·타이어', battery: '배터리', brakes: '제동장치', controls: '전자제어', seat_frame: '시트·프레임', other: '기타',
}
const recipientLabels: Record<string, string> = { general: '일반', public_assistance_recipient: '수급', unregistered: '미등록' }
const inspectionItemLabels: Record<string, string> = {
  'drive.motor_noise': '모터 소음',
  'drive.abnormal_speed': '속도 이상',
  'controls.battery_indicator': '배터리 표시 이상',
  'controls.charge_start': '충전 시작 불가',
  'brakes.delayed_response': '제동 지연',
  'brakes.pad_condition': '브레이크 패드 상태',
  'wheel_tire.frequent_puncture': '튜브 펑크 반복',
  'wheel_tire.frequent_wear': '타이어 마모 반복',
  'seat_frame.loose_frame': '프레임 유격',
  'seat_frame.seat_condition': '좌석 상태 이상',
}
const inspectionItemLabel = (value: unknown) => inspectionItemLabels[text(value)] ?? '기타 점검 항목'
const maskedPhone = (value: unknown) => {
  const phone = text(value)
  const match = phone.match(/^\+82(\d{2})(\d{4})(\d{4})$/)
  return match ? `0${match[1]}-****-${match[3]}` : '연락처 형식 확인 필요'
}

class CanonicalProjectionIntegrityError extends Error {
  constructor(readonly code: string) {
    super(`Canonical console projection integrity check failed: ${code}`)
    this.name = 'CanonicalProjectionIntegrityError'
  }
}

const assertTenantBound = (doc: Doc, tenantId: string, label: string) => {
  if (text(doc.tenant_id) !== tenantId) throw new CanonicalProjectionIntegrityError(`${label}_TENANT_SCOPE`)
}

const assertCanonicalId = (doc: Doc, field: string, label: string) => {
  if (text(doc[field]) !== doc.sourceDocId) throw new CanonicalProjectionIntegrityError(`${label}_PATH_BINDING`)
}

const canonicalDocs = (snapshot: { docs: QueryDocumentSnapshot[] }, tenantId: string, field: string, label: string) => {
  const values = docs(snapshot)
  values.forEach((doc) => {
    assertTenantBound(doc, tenantId, label)
    assertCanonicalId(doc, field, label)
  })
  return values
}

const canonicalNestedDocs = (
  snapshots: Array<{ docs: QueryDocumentSnapshot[] }>,
  parents: Doc[],
  tenantId: string,
  idField: string,
  parentField: string,
  label: string,
) => snapshots.flatMap((snapshot, index) => {
  const parent = parents[index]
  if (!parent) throw new CanonicalProjectionIntegrityError(`${label}_PARENT_MISSING`)
  const values = canonicalDocs(snapshot, tenantId, idField, label)
  values.forEach((doc) => {
    if (text(doc[parentField]) !== parent.sourceDocId) throw new CanonicalProjectionIntegrityError(`${label}_PARENT_BINDING`)
  })
  return values
})

export async function buildCanonicalConsoleSnapshot(db: Firestore, tenantId: string) {
  const tenant = db.collection('tenants').doc(tenantId)
  const [tenantDoc, peopleSnap, privatePeopleSnap, membershipSnap, devicesSnap, assignmentsSnap, repairsSnap, inspectionsSnap, stationsSnap, reportsSnap, tasksSnap, runSnap] = await Promise.all([
    tenant.get(), tenant.collection('people').get(), tenant.collection('privatePeople').get(), tenant.collection('memberships').get(),
    tenant.collection('devices').get(), tenant.collection('deviceAssignments').get(), tenant.collection('repairs').get(),
    tenant.collection('inspections').get(), tenant.collection('repairStations').get(), db.collection('user_welfare_reports').where('tenant_id', '==', tenantId).get(),
    db.collection('welfare_tasks').where('tenant_id', '==', tenantId).get(), tenant.collection('importRuns').orderBy('migration_epoch', 'desc').limit(1).get(),
  ])
  if (!tenantDoc.exists) return null
  const tenantData = tenantDoc.data()
  if (text(tenantData?.tenant_id) !== tenantId || tenantData?.status !== 'active') throw new CanonicalProjectionIntegrityError('TENANT_BINDING')
  const peopleDocs = canonicalDocs(peopleSnap, tenantId, 'person_id', 'PERSON')
  const privatePeopleDocs = canonicalDocs(privatePeopleSnap, tenantId, 'person_id', 'PRIVATE_PERSON')
  const privatePeople = new Map(privatePeopleDocs.map((person) => [text(person.person_id), person]))
  const memberships = canonicalDocs(membershipSnap, tenantId, 'firebase_uid', 'MEMBERSHIP')
  const deviceDocs = canonicalDocs(devicesSnap, tenantId, 'device_id', 'DEVICE')
  const assignmentDocs = canonicalDocs(assignmentsSnap, tenantId, 'assignment_id', 'ASSIGNMENT').filter((assignment) => assignment.status === 'active')
  const repairDocs = canonicalDocs(repairsSnap, tenantId, 'repair_id', 'REPAIR')
  const inspectionDocs = canonicalDocs(inspectionsSnap, tenantId, 'inspection_id', 'INSPECTION')
  const stationDocs = canonicalDocs(stationsSnap, tenantId, 'repair_station_id', 'REPAIR_STATION')
  const [itemSnapshots, observationSnapshots, stationPrivateSnapshots] = await Promise.all([
    Promise.all(repairDocs.map((repair) => tenant.collection('repairs').doc(text(repair.repair_id)).collection('items').get())),
    Promise.all(inspectionDocs.map((inspection) => tenant.collection('inspections').doc(text(inspection.inspection_id)).collection('observations').get())),
    Promise.all(stationDocs.map((station) => tenant.collection('repairStations').doc(text(station.repair_station_id)).collection('privateProfile').get())),
  ])
  const itemDocs = canonicalNestedDocs(itemSnapshots, repairDocs, tenantId, 'repair_item_id', 'repair_id', 'REPAIR_ITEM')
  const observationDocs = canonicalNestedDocs(observationSnapshots, inspectionDocs, tenantId, 'observation_id', 'inspection_id', 'OBSERVATION')
  const stationPrivateDocs = stationPrivateSnapshots.flatMap((snapshot, index) => {
    const station = stationDocs[index]
    if (!station) throw new CanonicalProjectionIntegrityError('REPAIR_STATION_PROFILE_PARENT_MISSING')
    const values = docs(snapshot)
    values.forEach((profile) => {
      assertTenantBound(profile, tenantId, 'REPAIR_STATION_PROFILE')
      if (profile.sourceDocId !== 'contact' || text(profile.repair_station_id) !== station.sourceDocId) throw new CanonicalProjectionIntegrityError('REPAIR_STATION_PROFILE_PATH_BINDING')
    })
    return values
  })
  const reportDocs = docs(reportsSnap)
  const taskDocs = docs(tasksSnap)
  reportDocs.forEach((report) => assertTenantBound(report, tenantId, 'LEGACY_REPORT'))
  taskDocs.forEach((task) => assertTenantBound(task, tenantId, 'LEGACY_TASK'))
  const importRuns = canonicalDocs(runSnap, tenantId, 'import_run_id', 'IMPORT_RUN')
  const importRun = importRuns[0]

  const personName = (personId: string | undefined) => text(privatePeople.get(personId ?? '')?.legal_name, '이름 미등록')
  const personById = new Map(peopleDocs.map((person) => [text(person.person_id), person]))
  const assignmentByDevice = new Map(assignmentDocs.map((assignment) => [text(assignment.device_id), assignment]))
  const deviceById = new Map(deviceDocs.map((device) => [text(device.device_id), device]))
  const stationById = new Map(stationDocs.map((station) => [text(station.repair_station_id), station]))
  const stationPrivateById = new Map(stationPrivateDocs.map((profile) => [text(profile.repair_station_id), profile]))
  const itemsByRepair = new Map<string, Doc[]>()
  for (const item of itemDocs) {
    const values = itemsByRepair.get(text(item.repair_id)) ?? []
    values.push(item)
    itemsByRepair.set(text(item.repair_id), values)
  }
  const observationsByInspection = new Map<string, Doc[]>()
  for (const observation of observationDocs) {
    const values = observationsByInspection.get(text(observation.inspection_id)) ?? []
    values.push(observation)
    observationsByInspection.set(text(observation.inspection_id), values)
  }

  const repairsByDevice = new Map<string, Doc[]>()
  for (const repair of repairDocs) {
    const values = repairsByDevice.get(text(repair.device_id)) ?? []
    values.push(repair)
    repairsByDevice.set(text(repair.device_id), values)
  }
  const inspectionsByDevice = new Map<string, Doc[]>()
  for (const inspection of inspectionDocs) {
    const values = inspectionsByDevice.get(text(inspection.device_id)) ?? []
    values.push(inspection)
    inspectionsByDevice.set(text(inspection.device_id), values)
  }
  const membershipByPerson = new Map(memberships.filter((membership) => membership.status === 'active').map((membership) => [text(membership.person_id), membership]))

  const colors = ['peach', 'blue', 'lilac', 'mint', 'yellow'] as const
  const users = peopleDocs.map((person, index) => {
    const personId = text(person.person_id)
    const assignments = assignmentDocs.filter((assignment) => text(assignment.person_id) === personId)
    const assignedDevices = assignments.map((assignment) => deviceById.get(text(assignment.device_id))).filter(Boolean)
    const personRepairs = assignedDevices.flatMap((device) => repairsByDevice.get(text(device?.device_id)) ?? []).sort((a, b) => (date(b.occurred_at)?.getTime() ?? 0) - (date(a.occurred_at)?.getTime() ?? 0))
    const personInspections = assignedDevices.flatMap((device) => inspectionsByDevice.get(text(device?.device_id)) ?? []).sort((a, b) => (date(b.started_at)?.getTime() ?? 0) - (date(a.started_at)?.getTime() ?? 0))
    const privatePerson = privatePeople.get(personId)
    return {
      userId: personId, name: personName(personId), code: personId, guardian: null,
      device: assignedDevices.length ? publicDeviceCode(assignedDevices[0]?.public_code) : '미배정',
      status: assignedDevices.length ? '정상' : '기기 미배정', last: dateLabel(person.updated_at), color: colors[index % colors.length],
      recipientType: recipientLabels[text(person.recipient_type_code)] ?? '지원구분 미확인',
      district: text(person.supported_district_code) === 'KR-11-200' ? '성동구' : '지역 미확인',
      contact: maskedPhone(privatePerson?.phone_e164), registeredAt: dateLabel(person.created_at),
      deviceCount: assignedDevices.length, repairCount: personRepairs.length, inspectionCount: personInspections.length,
      lastRepair: personRepairs[0] ? dateLabel(personRepairs[0].occurred_at) : '기록 없음',
      lastInspection: personInspections[0] ? dateLabel(personInspections[0].started_at) : '기록 없음',
      mobilityStatus: '수집 전', authStatus: membershipByPerson.has(personId) ? '로그인 연결됨' : '로그인 확인 필요',
    }
  })

  const devices = deviceDocs.map((device) => {
    const deviceId = text(device.device_id)
    const assignment = assignmentByDevice.get(deviceId)
    const ownerId = text(assignment?.person_id)
    const deviceRepairs = (repairsByDevice.get(deviceId) ?? []).sort((a, b) => (date(b.occurred_at)?.getTime() ?? 0) - (date(a.occurred_at)?.getTime() ?? 0))
    const deviceInspections = (inspectionsByDevice.get(deviceId) ?? []).sort((a, b) => (date(b.started_at)?.getTime() ?? 0) - (date(a.started_at)?.getTime() ?? 0))
    const latestInspection = deviceInspections[0]
    const latestIssues = latestInspection ? (observationsByInspection.get(text(latestInspection.inspection_id)) ?? []).filter((observation) => observation.response_status === 'issue') : []
    const timeline = [
      ...deviceRepairs.slice(0, 4).map((repair) => ({ id: text(repair.repair_id), date: dateLabel(repair.occurred_at), title: '과거 수리 이력', detail: (itemsByRepair.get(text(repair.repair_id)) ?? []).map((item) => categoryLabels[text(item.category_code)] ?? '기타').join(', ') || '작업 항목 미등록', tone: 'info' })),
      ...deviceInspections.slice(0, 2).map((inspection) => { const issues = (observationsByInspection.get(text(inspection.inspection_id)) ?? []).filter((observation) => observation.response_status === 'issue'); return { id: text(inspection.inspection_id), date: dateLabel(inspection.started_at), title: issues.length ? '자가점검 확인 필요' : '자가점검 기록', detail: issues.map((issue) => inspectionItemLabel(issue.item_code)).join(', ') || '정상 판정 근거 없음', tone: issues.length ? 'warning' : 'info' } }),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
    return {
      deviceId, userId: ownerId || `unassigned:${deviceId}`, id: publicDeviceCode(device.public_code), user: ownerId ? personName(ownerId) : '미배정',
      model: text(device.model_name, '모델 미등록'), health: latestIssues.length ? '점검 권장' : latestInspection ? '판정 보류' : '점검 기록 없음',
      battery: '—', mileage: '—', inspection: latestInspection ? dateLabel(latestInspection.started_at) : '미등록',
      state: latestIssues.length ? '주의' : ownerId ? '정상' : '대기', timeline,
    }
  })

  const repairs = repairDocs.slice().sort((a, b) => (date(b.occurred_at)?.getTime() ?? 0) - (date(a.occurred_at)?.getTime() ?? 0)).map((repair) => {
    const repairId = text(repair.repair_id)
    const deviceId = text(repair.device_id)
    const device = deviceById.get(deviceId)
    const assignment = assignmentByDevice.get(deviceId)
    const ownerId = text(assignment?.person_id)
    const stationId = text(repair.repair_station_id)
    const station = stationById.get(stationId)
    const workItems = (itemsByRepair.get(repairId) ?? []).map((item) => ({
      categoryCode: text(item.category_code), categoryLabel: categoryLabels[text(item.category_code)] ?? text(item.source_label, '기타'),
      actionCode: 'repair', actionLabel: '수리', quantity: typeof item.quantity === 'number' ? item.quantity : 1, lineAmountKrw: 0,
    }))
    const billedAmountKrw = amount(repair.billed_amount)
    return {
      id: repairId, userId: ownerId || `unassigned:${deviceId}`, deviceId, serviceInstitutionId: null, repairerId: null,
      user: ownerId ? `현재 배정 · ${personName(ownerId)}` : '당시 이용자 미확인', device: publicDeviceCode(device?.public_code),
      issue: workItems.map((item) => item.categoryLabel).join(', ') || '수리 항목 미등록', request: dateLabel(repair.occurred_at),
      partner: text(station?.display_name, '수리기관 미등록'), amount: billedAmountKrw == null ? '금액 미등록' : `₩${billedAmountKrw.toLocaleString('ko-KR')}`,
      workItems, stage: 'verified', domainStatus: 'completed', priority: repair.repair_kind === 'accident' ? '높음' : '보통', revision: 1,
      publicFundingInvolved: false, billedAmountKrw, subsidyContext: null, historical: true,
    }
  })

  const inspections = inspectionDocs.map((inspection) => {
    const deviceId = text(inspection.device_id)
    const device = deviceById.get(deviceId)
    const assignment = assignmentByDevice.get(deviceId)
    const ownerId = text(assignment?.person_id)
    const issues = (observationsByInspection.get(text(inspection.inspection_id)) ?? []).filter((observation) => observation.response_status === 'issue')
    return {
      id: text(inspection.inspection_id), repairId: null, userId: ownerId || `unassigned:${deviceId}`, deviceId,
      user: ownerId ? personName(ownerId) : '미배정 이용자', device: publicDeviceCode(device?.public_code), due: dateLabel(inspection.started_at),
      source: '과거 이용자 자가점검', reason: issues.map((issue) => inspectionItemLabel(issue.item_code)).join(', ') || '이상 응답 없음 · 정상 판정 근거 없음',
      status: issues.length ? '확인 필요' : '판정 보류', tone: issues.length ? 'warning' : 'info',
      evidence: issues.length ? issues.map((issue) => `자가점검 응답 · ${inspectionItemLabel(issue.item_code)}`) : ['과거 false 응답은 미관찰로 보존'],
      missing: '수리 담당자 현장 확인', action: issues.length ? '수리 요청 검토' : '현장 점검 시 확인', score: issues.length ? '주의' : '판정 보류', confidence: '검증되지 않은 과거 기록',
    }
  })

  const repairsPerStation = new Map<string, number>()
  repairDocs.forEach((repair) => repairsPerStation.set(text(repair.repair_station_id), (repairsPerStation.get(text(repair.repair_station_id)) ?? 0) + 1))
  const partners = stationDocs.map((station) => {
    const stationId = text(station.repair_station_id)
    const profile = stationPrivateById.get(stationId)
    return { institutionId: stationId, name: text(station.display_name, '기관명 미등록'), contact: text(profile?.telephone, '연락처 미등록'), repairers: [], active: '0건', completed: `${repairsPerStation.get(stationId) ?? 0}건`, sla: '—', tone: 'success' }
  })

  const totalRepairKrw = repairDocs.reduce((sum, repair) => sum + (amount(repair.billed_amount) ?? 0), 0)
  const weekdayCounts = Array.from({ length: 7 }, () => 0)
  repairDocs.forEach((repair) => { const occurred = date(repair.occurred_at); if (occurred) weekdayCounts[(occurred.getDay() + 6) % 7] += 1 })
  const busiestDay = weekdayCounts.indexOf(Math.max(...weekdayCounts))
  const issueCounts = (importRun?.issue_reason_counts ?? {}) as Record<string, number>
  const mappedCounts = (importRun?.mapped_counts ?? {}) as Record<string, number>
  const reportsByUid = new Map(memberships.map((membership) => [text(membership.firebase_uid), text(membership.person_id)]))
  const reports = reportDocs.map((report) => ({
    title: `${personName(reportsByUid.get(text(report.userId)))} 복지 보고서`, type: '과거 생성 보고서', date: dateLabel(report.updatedAt ?? report.createdAt),
    state: '근거 재검토 필요', facts: '검증 근거 없음',
  }))

  return {
    dashboard: {
      metrics: [
        { label: '과거 수리 이력', value: String(repairs.length), suffix: '건', trend: `검토대상 ${issueCounts.invalid_date ?? 0}건 별도`, tone: 'orange', icon: 'repair' },
        { label: '자가점검 기록', value: String(inspections.length), suffix: '건', trend: `관계 오류 ${issueCounts.missing_reference ?? 0}건 포함`, tone: 'purple', icon: 'check' },
        { label: '과거 수리비 기록', value: `₩${totalRepairKrw.toLocaleString('ko-KR')}`, suffix: '', trend: '지원금 원장과 별개', tone: 'green', icon: 'money' },
        { label: '등록 기기', value: String(devices.length), suffix: '대', trend: `이용자 연결 ${assignmentDocs.length}대`, tone: 'blue', icon: 'device' },
      ],
      attention: [
        { icon: 'check', color: 'purple', title: `자가점검 확인 ${inspections.filter((item) => item.tone === 'warning').length}건`, description: '이상 응답이 기록된 기기를 확인하세요', time: '과거 기록', action: '점검 보기', destination: 'inspections' },
        { icon: 'device', color: 'blue', title: `미배정 기기 ${devices.filter((item) => item.user === '미배정').length}대`, description: '이용자 연결 정보가 없는 기기입니다', time: '관계 확인', action: '기기 보기', destination: 'devices' },
        { icon: 'repair', color: 'orange', title: `과거 수리 이력 ${repairs.length}건`, description: '현재 수리 업무와 분리된 이관 기록입니다', time: '전체 기간', action: '수리 보기', destination: 'repairs' },
      ],
      weeklyBars: ['월', '화', '수', '목', '금', '토', '일'].map((day, index) => ({ day, value: weekdayCounts[index], active: index === busiestDay })), weeklyChange: '전체 기간',
    },
    users, devices, repairs, ledger: [], inspections, partners, reports,
    services: [
      { name: 'Firebase 표준 데이터', detail: `이관 해시 ${text(importRun?.manifest_hash).slice(0, 12)}`, value: '연결됨', status: '정상', tone: 'success' },
      { name: '이용자·기기 연결', detail: `${assignmentDocs.length}/${deviceDocs.length}대 연결`, value: `${deviceDocs.length}대`, status: assignmentDocs.length === deviceDocs.length ? '정상' : '확인 필요', tone: assignmentDocs.length === deviceDocs.length ? 'success' : 'warning' },
      { name: 'GPS 수집', detail: '주행·위치 원본 0건', value: '수집 전', status: '확인 필요', tone: 'warning' },
      { name: '지원금 원장', detail: '과거 수리비를 거래로 변환하지 않음', value: '기록 없음', status: '확인 필요', tone: 'warning' },
      { name: '과거 보고서 작업', detail: `작업 ${taskDocs.length}건 · 보고서 ${reportDocs.length}건`, value: '재검토 필요', status: '확인 필요', tone: 'warning' },
    ],
    source: { projectId: 'soo-ri', tenantId, canonical: true, collectionCounts: { people: peopleDocs.length, devices: deviceDocs.length, repairs: repairDocs.length, inspections: inspectionDocs.length, repairStations: stationDocs.length, reports: reportDocs.length, tasks: taskDocs.length }, mappedCounts },
  }
}
