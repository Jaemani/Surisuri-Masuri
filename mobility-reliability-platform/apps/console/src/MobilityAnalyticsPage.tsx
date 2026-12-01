import { lazy, Suspense, useState } from 'react'
import type { DeviceRecord, UserRecord, ProductOperationsRepository } from './data/productOperationsRepository'
import { ResearchAnalysisBoundary } from './ResearchAnalysisBoundary'
const MobilityDemoPage = lazy(() => import('./MobilityDemoPage'));

const dailyDistance = [
  { day: '월', value: 0 },
  { day: '화', value: 0 },
  { day: '수', value: 0 },
  { day: '목', value: 0 },
  { day: '금', value: 0 },
  { day: '토', value: 0 },
  { day: '일', value: 0 },
]

export function MobilityAnalyticsPage({ users, devices, repository, tenantId }: { users: UserRecord[]; devices: DeviceRecord[]; repository: ProductOperationsRepository; tenantId: string }) {
  const [visibleCount, setVisibleCount] = useState(12)
  const maxDistance = Math.max(1, ...dailyDistance.map((item) => item.value))
  const linkedDevices = devices.filter((device) => device.user !== '미배정').length
  if (import.meta.env.VITE_OPERATIONS_SOURCE === 'demo' && repository.researchAnalysisSource === 'fixture') return <>
    <Suspense fallback={<p>이동 요약을 불러오는 중입니다.</p>}><MobilityDemoPage users={users} /></Suspense>
    <details className="panel" style={{ padding: 24, marginTop: 24 }}>
      <summary>기관 수리 기록 연구 분석</summary>
      <ResearchAnalysisBoundary repository={repository} tenantId={tenantId} />
    </details>
  </>;

  return <>
    <div className="page-intro inner mobility-intro">
      <div>
        <p className="eyebrow">MOBILITY / GPS ANALYTICS</p>
        <h1>이동 데이터 분석</h1>
        <p className="intro-copy">이용자별 GPS 수집 상태와 이동량 변화를 확인하고 점검·지원 업무에 활용합니다.</p>
      </div>
      <div className="intro-actions">
        <button className="date-button">최근 7일 <span>⌄</span></button>
        <button className="primary-button">수집 설정 확인</button>
      </div>
    </div>

    <ResearchAnalysisBoundary repository={repository} tenantId={tenantId} />

    <section className="mobility-privacy" aria-label="GPS 개인정보 보호 안내">
      <div className="mobility-shield">✓</div>
      <div><strong>GPS 수집 컬렉션을 연결할 준비가 되어 있습니다.</strong><span>현재 Firebase에는 GPS 이동 기록이 없습니다. 수집을 시작하면 거리·시간·생활권 집계와 접근 이력이 이 화면에 표시됩니다.</span></div>
      <button>접근 정책</button>
    </section>

    <div className="mobility-metrics">
      <article><span>GPS 수집 연결</span><strong>0<small>대</small></strong><em>등록 기기 {devices.length}대 · 이용자 연결 {linkedDevices}대</em></article>
      <article><span>최근 7일 이동</span><strong>0<small>km</small></strong><em>수집 기록 없음</em></article>
      <article><span>평균 이동 시간</span><strong>—</strong><em>이동 종료 기록 필요</em></article>
      <article><span>수집 완전성</span><strong>—</strong><em>GPS batch 연결 필요</em></article>
    </div>

    <div className="mobility-grid">
      <section className="panel mobility-chart-panel">
        <div className="mobility-panel-head"><div><p className="eyebrow">DISTANCE TREND</p><h2>요일별 이동 거리</h2></div><span>GPS 수집 대기</span></div>
        <div className="mobility-chart">
          <div className="mobility-y-axis"><span>60 km</span><span>40 km</span><span>20 km</span><span>0</span></div>
          <div className="mobility-bars">{dailyDistance.map((item) => <div key={item.day}><span style={{ height: `${Math.round(item.value / maxDistance * 100)}%` }}><b>{item.value}</b></span><small>{item.day}</small></div>)}</div>
        </div>
      </section>

      <section className="panel mobility-time-panel">
        <div className="mobility-panel-head"><div><p className="eyebrow">TIME DISTRIBUTION</p><h2>시간대별 이동 분포</h2></div><span>이동 0회</span></div>
        <div className="time-distribution">
          <div><span>06–09시</span><i><b style={{ width: '0%' }} /></i><strong>0회</strong></div>
          <div><span>09–12시</span><i><b style={{ width: '0%' }} /></i><strong>0회</strong></div>
          <div><span>12–15시</span><i><b style={{ width: '0%' }} /></i><strong>0회</strong></div>
          <div><span>15–18시</span><i><b style={{ width: '0%' }} /></i><strong>0회</strong></div>
          <div><span>18시 이후</span><i><b style={{ width: '0%' }} /></i><strong>0회</strong></div>
        </div>
        <div className="mobility-insight"><span>분석 상태</span><strong>수집 데이터 대기</strong><p>GPS 이동 종료 기록이 들어오면 시간대 분포를 자동 계산합니다.</p></div>
      </section>
    </div>

    <section className="panel mobility-user-panel">
      <div className="mobility-panel-head"><div><p className="eyebrow">BENEFICIARY SUMMARY</p><h2>이용자별 이동 요약</h2></div><div className="mobility-search">⌕ 이용자·기기 검색</div></div>
      <div className="mobility-user-head"><span>이용자 / 기기</span><span>이동 횟수</span><span>이동 거리</span><span>누적 시간</span><span>수집 상태</span></div>
      {users.slice(0, visibleCount).map((user) => <button className="mobility-user-row" key={user.userId}>
        <span className="mobility-user"><i>{user.name.slice(0, 1)}</i><span><strong>{user.name}</strong><small>{user.device}</small></span></span>
        <strong>—</strong><strong>—</strong><span>—</span>
        <em className="muted">수집 대기</em>
      </button>)}
      <div className="mobility-user-foot"><span>{Math.min(visibleCount, users.length)} / {users.length}명 표시 · 예정 수집 항목: 이동 시작·종료 시각, 거리, 이동 시간, GPS 정확도</span>{visibleCount < users.length && <button onClick={() => setVisibleCount((count) => count + 12)}>이용자 더 보기</button>}</div>
    </section>
  </>
}
