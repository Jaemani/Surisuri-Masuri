import { useState } from 'react';
import { mobilityDemoScenario, mobilityDemoEvaluation } from '../../../packages/domain-workflows/src/mobility-demo.js';
import type { UserRecord } from './data/productOperationsRepository';
import './MobilityDemoPage.css';

const choices = [{ key: 'usual', label: '평소 이용' }, { key: 'increased', label: '이동량 증가' }, { key: 'after_repair', label: '수리 후' }] as const;
const labels = ['타이어·바퀴', '제동장치', '배터리'];
export default function MobilityDemoPage({ users }: { users: UserRecord[] }) {
  const [scenario, setScenario] = useState<typeof choices[number]['key']>('increased');
  const [period, setPeriod] = useState(30), [search, setSearch] = useState(''), [policy, setPolicy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const data = mobilityDemoScenario(scenario);
  const rows = users.map((user, i) => {
    const scale = i === 0 ? 1 : [.65, .45, .8, .55][(i - 1) % 4]!;
    const trips = data.trips.slice(-period).filter((trip) => trip.km > 0);
    return { ...user, km: Math.round(trips.reduce((sum, trip) => sum + trip.km * scale, 0) * 10) / 10, trips: trips.length, minutes: Math.round(trips.reduce((sum, trip) => sum + trip.km * scale, 0) / 4 * 60) };
  });
  const visible = rows.filter((row) => `${row.name} ${row.device}`.includes(search));
  const picked = rows.find((row) => row.userId === selected);
  const bars = Array.from({ length: 5 }, (_, i) => data.trips.slice(i * 6, i * 6 + 6).reduce((sum, trip) => sum + trip.km, 0));
  return <>
    <div className="page-intro inner"><div><p className="eyebrow">MOBILITY & MAINTENANCE</p><h1>이동 데이터 분석</h1><p className="intro-copy">이동량과 부위별 수리 이력을 함께 확인하고 점검 상담으로 연결합니다.</p></div><span className="mobility-demo-label">예시 기록 · 실제 GPS와 분리</span></div>
    <section className="panel mobility-model-panel" aria-label="이동량 기반 점검 안내">
      <div className="mobility-panel-head"><div><p className="eyebrow">김정자 · MR-2208</p><h2>사용량 변화에 따른 부위별 점검 안내</h2></div><div role="group" aria-label="점검 비교 조건" className="mobility-model-choices">{choices.map((choice) => <button key={choice.key} aria-pressed={scenario === choice.key} className={scenario === choice.key ? 'active' : ''} onClick={() => setScenario(choice.key)}>{choice.label}</button>)}</div></div>
      <div className="mobility-metrics"><article><span>최근 30일 이동 거리</span><strong>{data.km30}<small>km</small></strong><em>{scenario === 'usual' ? '평소 이용 조건' : '평소 60km 대비 3배'}</em></article><article><span>이용 일수</span><strong>{data.activeDays}<small>일</small></strong><em>날짜별 기록에서 합산</em></article><article><span>분석 부위</span><strong>3<small>개</small></strong><em>타이어·제동장치·배터리</em></article></div>
      <table className="mobility-model-table"><thead><tr><th>부위</th><th>마지막 수리 후</th><th>이전 수리</th><th>모형 참고값</th><th>확인할 내용</th></tr></thead><tbody>{data.parts.map((part, i) => <tr key={part.part}><th>{labels[i]}</th><td>{part.daysSinceRepair}일</td><td>{part.priorRepairs}건</td><td><strong>{(part.probability * 100).toFixed(1)}%</strong></td><td>{part.action === 'routine' ? '기본 관리 안내' : part.action === 'check' ? '자가점검 안내' : '점검 상담 안내'}</td></tr>)}</tbody></table>
      <div className="mobility-model-notice">{scenario === 'after_repair' ? '3일 전 타이어·제동장치 수리를 반영했습니다. 배터리는 수리하지 않아 결과가 유지됩니다.' : scenario === 'increased' ? '수리 이력은 그대로 두고 이동량을 60km에서 180km로 변경한 조건입니다.' : '평소 이동량과 부위별 수리 이력을 함께 반영한 조건입니다.'} <b>모형 출력은 실제 고장 확률이나 안전 판정이 아닙니다.</b></div>
      <details><summary>계산 근거와 검증 범위</summary><p>같은 기기의 일별 이동 기록과 수리 이력에서 입력을 계산합니다. mock 120대·2,160개 관측을 96대 학습·24대 평가로 분리했습니다. 다음 30일 수리 발생이 표적이며, 미래 수리일은 입력에서 제외합니다.</p><p>확률 예측 오차(Brier): {mobilityDemoEvaluation.brier.toFixed(3)}. 비교 기준과 한계는 기술 보고서에서 확인합니다. 실제 이용자의 예측 성능은 검증되지 않았습니다.</p></details>
    </section>
    <div className="mobility-grid"><section className="panel mobility-model-panel"><div className="mobility-panel-head"><h2>이동 거리 추이</h2><span>6일 단위 · 김정자</span></div><div className="mobility-model-bars">{bars.map((km, i) => <div key={i}><b>{km}km</b><i style={{ height: `${km / 40 * 120}px` }} /><span>{i * 6 + 1}~{i * 6 + 6}일차</span></div>)}</div></section><section className="panel mobility-model-panel"><h2>기록을 확인하고 다음 업무로</h2><ol className="mobility-model-steps"><li>이용자별 이동량 변화 확인</li><li>수리한 부위와 경과일 대조</li><li>기본 관리·자가점검·상담 안내 구분</li><li>담당자가 현재 증상과 기록을 검토</li></ol><p className="muted">낮은 참고값이 고장 없음을 뜻하지 않습니다. 현재 이상이 있으면 수치와 관계없이 점검합니다.</p></section></div>
    <section className="panel mobility-model-panel"><div className="mobility-panel-head"><h2>이용자별 이동 요약</h2><div className="mobility-model-filters"><select aria-label="이동량 집계 기간" value={period} onChange={(event) => setPeriod(Number(event.target.value))}><option value={30}>최근 30일</option><option value={7}>최근 7일</option></select><input aria-label="이동 요약 이용자 검색" placeholder="이용자·기기 검색" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div><table className="mobility-model-table"><thead><tr><th>이용자 / 기기</th><th>이용일</th><th>거리</th><th>누적 시간</th><th>확인</th></tr></thead><tbody>{visible.map((row) => <tr key={row.userId}><td><strong>{row.name}</strong><small>{row.device}</small></td><td>{row.trips}일</td><td>{row.km}km</td><td>{row.minutes}분</td><td><button onClick={() => setSelected(selected === row.userId ? null : row.userId)}>요약 보기</button></td></tr>)}</tbody></table>{visible.length === 0 ? <p>검색 결과가 없습니다.</p> : null}{picked ? <div className="mobility-model-notice" role="status"><b>{picked.name} · {picked.device}</b> 최근 {period}일 {picked.km}km, 이용 {picked.trips}일. 거리와 시간은 예시 이동 기록에서 산출하며 현재 기기 상태의 안전 판정은 아닙니다.</div> : null}<button className="date-button" onClick={() => setPolicy(!policy)} aria-expanded={policy}>집계·접근 기준 {policy ? '닫기' : '보기'}</button>{policy ? <p>성동구장애인종합복지관 범위의 예시 기록입니다. 원본 이동 경로와 좌표는 표시하지 않으며 실제 운영 자료에 합산하지 않습니다. 미수집 기록을 정상이나 0km로 판단하지 않습니다.</p> : null}</section>
  </>;
}
