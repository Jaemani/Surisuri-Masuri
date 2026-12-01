import { useMemo, useState } from "react";
import type { RepairResearchEvidence } from './data/researchAnalysisAdapter';
import { inspectionAdvice, type InspectionAdviceInput } from "./inspectionAdvice";
import "./ExperimentalRepairAnalysis.css";

function useInspectionAdvice(input: InspectionAdviceInput) {
  return useMemo(() => inspectionAdvice(input), [input.historicalRepairCount, input.explicitIssueReported]);
}

export function ExperimentalRepairAnalysis({ evidence, fixture = false }: { evidence: RepairResearchEvidence; fixture?: boolean }) {
  const [view, setView] = useState<"results" | "advice">("results");
  const [scenario, setScenario] = useState<"history" | "issue" | "unknown">("history");
  const advice = useInspectionAdvice({
    historicalRepairCount: scenario === "history" ? 1 : null,
    explicitIssueReported: scenario === "issue",
  });
  return <section className="panel repair-analysis" aria-labelledby="repair-analysis-title">
    <header className="repair-analysis-head">
      <div><p className="eyebrow">REPAIR HISTORY / OFFLINE RESEARCH</p>
        <h2 id="repair-analysis-title">기존 수리 이력 기반 점검 분석</h2>
        <p>추가 수집 없이 확보된 성동구 수리 이력으로 점검 안내의 근거를 검토합니다. 현재 선택 기관의 실시간 집계가 아닌 고정 연구 자료입니다.</p></div>
      <span className="repair-analysis-tag">{fixture ? '데모 연구 fixture · 운영 유효성 아님' : '실험 결과 · 운영 적용 보류'}</span>
    </header>
    <div className="repair-analysis-stats">
      <article><span>분석한 수리</span><strong>{evidence.eligibleRepairs}<small>건</small></strong><p>원본 {evidence.sourceRepairs}건 · 제외 {evidence.excludedRecords}건</p></article>
      <article><span>기기 그룹</span><strong>{evidence.deviceGroups}<small>대</small></strong><p>이름·연락처·GPS 제외</p></article>
      <article><span>사고 표시 수리</span><strong>{evidence.accidentFlagRecords}<small>건</small></strong><p>사고율·사고 확률이 아님</p></article>
    </div>
    <div className="repair-analysis-tabs" role="tablist" aria-label="수리 이력 분석 보기">
      <button type="button" role="tab" aria-selected={view === "results"} aria-controls="repair-results" id="repair-results-tab" onClick={() => setView("results")}>분석 결과</button>
      <button type="button" role="tab" aria-selected={view === "advice"} aria-controls="repair-advice" id="repair-advice-tab" onClick={() => setView("advice")}>점검 안내 방식</button>
    </div>
    {view === "results" ? <div role="tabpanel" id="repair-results" aria-labelledby="repair-results-tab">
      <div className="repair-analysis-columns">
        <div><h3>부위별 분석 근거</h3><p className="repair-analysis-note">한 수리에 여러 부위가 포함될 수 있습니다.</p>
          <div className="repair-analysis-table-scroll"><table><thead><tr><th scope="col">부위</th><th scope="col">수리 기록</th><th scope="col">반복 간격</th></tr></thead>
            <tbody>{evidence.components.map((component) => <tr key={component.code}><th scope="row">{component.label}</th><td>{component.repairRecords}건</td><td>{component.recurrencePairs ? `${component.recurrencePairs}쌍` : "표본 없음 · 추정 보류"}</td></tr>)}</tbody>
          </table></div>
        </div>
        <div className="repair-interval-comparison"><h3>다음 기록된 수리까지의 간격</h3>
          <p>같은 부위가 다시 수리된 사례의 일수만 비교했습니다. 고장 시점이나 정비 기한을 뜻하지 않습니다.</p>
          <div className="repair-analysis-score"><span>중앙값 기준선</span><strong>{evidence.medianBaselineMAEDays.toFixed(3)}<small>일</small></strong><em>평균 절대 오차</em></div>
          <div className="repair-analysis-score"><span>Ridge 회귀</span><strong>{evidence.ridgeMAEDays.toFixed(3)}<small>일</small></strong><em>평균 절대 오차</em></div>
          <p className="repair-analysis-note">학습 {evidence.trainPairs}쌍·{evidence.trainGroups}대 / 평가 {evidence.testPairs}쌍·{evidence.testGroups}대. 기기와 시간 분리 평가.</p>
          <strong className="repair-analysis-caveat">평가 표본이 적어 사고 예방 효과나 일반화 성능은 입증되지 않았습니다.</strong>
        </div>
      </div>
    </div> : <div role="tabpanel" id="repair-advice" aria-labelledby="repair-advice-tab" className="repair-advice-preview">
      <div><h3>근거에 따라 안내를 구분합니다</h3><p>안내 규칙 미리보기이며 특정 이용자의 현재 상태나 모델 예측이 아닙니다.</p>
        <label htmlFor="repair-advice-scenario">확인된 근거</label>
        <select id="repair-advice-scenario" value={scenario} onChange={(event) => setScenario(event.target.value as typeof scenario)}>
          <option value="history">해당 부위의 과거 수리 이력</option><option value="issue">사용자가 보고한 현재 이상</option><option value="unknown">기록 없음 또는 확인 불가</option>
        </select>
      </div>
      <article aria-live="polite"><span>{advice.basis}</span><h3>{advice.title}</h3><p>{advice.message}</p><small>위험 확률·자동 정비 기한은 제공하지 않습니다.</small></article>
    </div>}
    <footer className="repair-analysis-foot"><span>자료 기간 {evidence.dateRange[0]}–{evidence.dateRange[1]} · 확인 {evidence.observedAt}</span>
      <details><summary>분석 범위와 한계</summary><p>사고가 없었던 전체 기기·주행 시간은 관찰되지 않았습니다. 마지막 수리를 정상/비사고로 간주하지 않았으며, 오래된 이력으로 현재 안전을 판단하지 않습니다. 배터리 반복 간격은 0쌍입니다. 사용자별 연결·알림은 아직 운영에 적용하지 않았습니다.</p><code>dataset {evidence.datasetSha256.slice(0, 16)}…</code></details>
    </footer>
  </section>;
}
