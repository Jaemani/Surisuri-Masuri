import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { evaluateMobilityAblations, mobilityDemoScenario } from '../packages/domain-workflows/src/mobility-demo.js';

// A copy manuscript, not a new slide deck. No private records or credentials are loaded.
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'output/pdf');
const qa = resolve(root, 'tmp/pdfs/impact-presentation-copy');
await mkdir(out, { recursive: true });
await mkdir(qa, { recursive: true });
const e = evaluateMobilityAblations();
const h = e.historyOnly, m = e.mobilityAndHistory;
const selected = Math.ceil(m.n * .2);
const hc = Math.round(h.top20Precision * selected), mc = Math.round(m.top20Precision * selected);
const reduction = ((h.brier - m.brier) / h.brier * 100).toFixed(2);
if (selected !== 87 || hc !== 18 || mc !== 25) throw new Error('Evidence changed: review the copy before publication.');
const fixed = (x, n = 3) => x.toFixed(n);
const pct = x => (x * 100).toFixed(1);
const scenarios = ['usual', 'increased', 'after_repair'].map(mobilityDemoScenario);
const footer = n => `<footer>수리수리마수리 · 결과공유회 교체 원고 · 근거 확인 2026.11.10 <span>${n} / 7</span></footer>`;
const head = (tag, title, sub) => `<div class="eyebrow">${tag}</div><h1>${title}</h1><p class="lead">${sub}</p>`;
const copy = body => `<div class="copy">${body}</div>`;
let html = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>수리수리마수리 결과공유회 · 모델과 확산 전략 교체 원고</title>
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e8edf4;color:#162c45;font-family:'Apple SD Gothic Neo',-apple-system,BlinkMacSystemFont,sans-serif;font-size:10.1pt;line-height:1.6}.page{width:210mm;height:297mm;margin:14px auto;background:white;position:relative;padding:17mm 18mm 19mm;break-after:page}.page:last-child{break-after:auto}.eyebrow{color:#1767cf;font-size:9.5pt;font-weight:700;letter-spacing:.04em}h1{font-size:24pt;line-height:1.3;margin:9px 0 12px;letter-spacing:-.025em}h2{font-size:14.5pt;line-height:1.4;margin:18px 0 7px}h3{font-size:11pt;margin:11px 0 5px}.lead{font-size:11pt;color:#52667c;margin:0 0 16px}p{margin:7px 0}.copy{border-top:3px solid #1e75dc;background:#f2f7fd;padding:15px 17px;margin:10px 0 13px}.copy h2{font-size:18pt;line-height:1.42;margin:3px 0 10px;color:#13385f}.copy h3{color:#205eaa}.bigline{font-size:26pt;font-weight:800;color:#1669cb;line-height:1.4;margin:12px 0 5px}.note{font-size:8.8pt;color:#566a80;line-height:1.55}.script{border-left:3px solid #b3c9e5;padding:1px 0 1px 13px;font-size:10.5pt}.decision{padding:10px 13px;border-left:3px solid #2576d4;background:#f0f6fd;margin:12px 0}table{width:100%;border-collapse:collapse;font-size:9.1pt;line-height:1.5;margin:10px 0}th,td{text-align:left;vertical-align:top;padding:8px 8px;border-bottom:1px solid #dce5ee}th{background:#edf3fa;color:#23486e}td:first-child{font-weight:600}ul,ol{margin:8px 0;padding-left:19px}li{margin:5px 0}b{font-weight:700}a{color:#1767bf;text-decoration:none;overflow-wrap:anywhere}code{font-family:ui-monospace,monospace;font-size:8pt;overflow-wrap:anywhere}footer{position:absolute;bottom:9mm;left:18mm;right:18mm;border-top:1px solid #dce5ee;padding-top:7px;font-size:8pt;color:#687d93}footer span{float:right}.tight td,.tight th{padding:6px 7px}.small{font-size:9.3pt}.label{font-size:9pt;color:#526a83;font-weight:700}.sources p{margin:10px 0}.sources code{font-size:8.1pt}.source-title{font-weight:700;color:#274e77}@media print{body{background:#fff}.page{margin:0}}
p,td,th,h1,h2,h3,li{word-break:keep-all}
</style>
<section class="page">
${head('08 교체 원고 / 모델 구현과 검증', '모델의 기능과 비교 결과를<br>한 장에서 설명합니다', '본문에 붙여 넣을 문안과 발표 멘트입니다. 상세 실험 조건은 4쪽에 분리했습니다.')}
<div class="label">슬라이드 본문</div>
${copy(`<h2>이동량 기반 점검 모델을 만들고<br>비교 검증했습니다</h2>
<p>최근 30일 이동거리와 부위별 수리 이력을 반영해<br><b>다음 30일 수리 발생의 참고값과 점검 안내</b>를 제공합니다.</p>
<h3>120대 가상기기 모의평가</h3>
<div class="bigline">수리 발생 관측 18개에서 25개로</div>
<p>같은 87개 우선 확인 범위에서 <b>7개 더 포착</b><br>수리 이력만 사용한 모델과 이동량을 추가한 모델 비교</p>
<table><tr><th>비교 지표</th><th>수리 이력만</th><th>이동량 추가</th></tr><tr><td>우선 확인 중 수리 발생 비율</td><td>${pct(h.top20Precision)}%</td><td><b>${pct(m.top20Precision)}%</b></td></tr><tr><td>확률 오차 Brier · 낮을수록 좋음</td><td>${fixed(h.brier,4)}</td><td><b>${fixed(m.brier,4)}</b></td></tr></table>
<p><b>기능 연결</b>　부위별 참고값과 근거를 보여주고, 자가점검·상담 요청으로 연결</p>
<p class="note">학습 96대 / 평가 24대. 평가 432개 관측 중 상위 20%인 87개 비교.<br>관측 단위는 기기·부위·월말 시점. 사용량과 수리 발생의 관계를 가정한 모의자료이며 실제 예측 성능·예방 효과는 아직 검증 전입니다. [1]</p>`)}
<h2>발표 멘트 · 약 45초</h2>
<div class="script"><p>이동량과 수리 이력을 함께 반영하는 부위별 점검 모델을 구현했습니다. 최근 30일 이동거리, 마지막 수리 후 경과일과 수리 횟수로 다음 30일의 수리 발생을 추정하고, 점검 안내에 연결합니다. 가상기기 120대로 비교했을 때, 같은 87개 후보 안에 후속 수리가 발생한 관측을 이력만 쓴 모델은 18개, 이동량을 더한 모델은 25개 포함했습니다. 사용량의 영향을 가정한 모의평가이므로 실제 예방 효과를 입증한 것은 아닙니다. 지금 확보한 성과는 모델이 작동하는 기능과, 추가 정보를 같은 조건에서 비교하는 검증 체계입니다.</p></div>
<p class="note"><b>배치:</b> 왼쪽에 ‘18개 / 25개’ 동일 기준 막대 비교, 오른쪽에 입력과 부위별 안내 화면. AUC와 기존 MAE 그래프는 백업으로 이동합니다. ‘모의평가’ 표시는 숫자 가까이에 유지합니다.</p>
${footer(1)}</section>
<section class="page">
${head('09 교체 원고 / 운영과 확산', '확산 단위를 지역 수에서<br>기관의 업무로 바꿉니다', '도입 이유, 첫 수요자, 다음 기관으로 넘어갈 기준이 보여야 실행 가능한 전략이 됩니다.')}
<div class="label">슬라이드 본문</div>
${copy(`<h2>성동의 업무 흐름을 검증하고,<br>같은 구조의 수리기관으로 넓히겠습니다</h2>
<p><b>도입 가치</b>　기기별 이력 조회부터 작업 검증·지원금 기록까지<br>수기로 옮겨 적고 다시 확인하는 업무를 줄이는 것이 목표입니다.</p>
<table><tr><th>확산 단계</th><th>제공할 것</th><th>다음 단계의 조건</th></tr>
<tr><td>1. 성동 협력 현장</td><td>이용자·수리자·기관의<br>한 요청 처리 흐름</td><td>기록 누락과 처리시간을<br>기존 업무와 비교</td></tr>
<tr><td>2. 유사 수리기관<br>1곳 추가 실증</td><td>대장 이관 양식, QR,<br>역할별 교육, 결과 보고</td><td>다른 담당자도 반복 사용<br>기관 간 권한 분리 확인</td></tr>
<tr><td>3. 복수 지역 운영</td><td>지정업체의 반복 업무를<br>기관별 설정으로 지원</td><td>지역별 지원 기준·서식,<br>운영 책임과 예산 합의</td></tr></table>
<p><b>협의 대상</b>　수리센터 운영기관과 지자체 담당 부서<br><b>연계 대상</b>　광역 보조기기센터의 수리기관 네트워크</p>
<p class="note">향후 추진안입니다. 추가 기관 도입·계약·예산 확보를 완료한 상태로 표현하지 않습니다. 광역센터는 기존 수리관리 체계와의 연계 및 현장 검토를 협의할 대상입니다. [5, 6]</p>`)}
<h2>발표 멘트 · 약 40초</h2>
<div class="script"><p>기관에는 수리 이력과 작업 결과를 다시 옮겨 적는 업무를 줄이는 가치로 제안하겠습니다. 먼저 성동 협력 현장에서 기록 누락과 처리시간을 측정하고, 업무 구조가 비슷한 기관 한 곳에 같은 방식으로 적용하겠습니다. 이관 양식과 담당자 교육을 함께 제공해 다른 기관도 운영할 수 있는지 확인합니다. 이후 여러 지역을 맡는 수리업체와 지자체 담당 부서로 넓히되, 지원금 기준과 권한은 기관별로 분리합니다. 광역센터에는 기존 수리관리 체계와의 연계를 협의하겠습니다.</p></div>
<p class="note"><b>배치:</b> 세 단계 표를 중심에 두고 하단에 도입 판단 지표를 넣습니다. 기존 방문 사진·연혁은 앞 장이나 백업으로 옮깁니다. ‘성동구 도입 완료’는 계약·상시 운영 근거가 확인되지 않아 ‘성동 협력 현장’으로 바꿉니다.</p>
${footer(2)}</section>
<section class="page">
${head('10 교체 원고 / 도달점', '완료한 개발 성과와<br>다음 실증을 구분해 마무리합니다', '출시 여부보다 이번 프로젝트에서 실제로 확보한 기능과 검증 결과를 중심에 둡니다.')}
<div class="label">슬라이드 본문</div>
${copy(`<h2>수리 이력이 다음 점검에 쓰이도록<br>기능과 검증 체계를 구현했습니다</h2>
<table><tr><th>이번에 만든 것</th><th>확인한 범위</th></tr>
<tr><td>수리 처리 흐름</td><td>이용자 접수, 수리자 작업 기록,<br>기관 검증과 지원금 기록 기능</td></tr>
<tr><td>이동량 기반 점검 안내</td><td>부위별 참고값·입력 근거·상담 연결<br>기록 변화에 따른 안내 갱신</td></tr>
<tr><td>비교 평가 체계</td><td>기존 수리 자료 134건 재평가<br>가상기기 120대의 모델 비교</td></tr></table>
<h3>다음 실증의 질문</h3>
<p>기관의 기록 누락과 중복 입력이 줄어드는가?<br>같은 점검 여력에서, 확인할 대상을 더 잘 찾는가?</p>
<p><b>측정 지표</b>　기록 완결률 · 담당자 입력시간<br>점검 안내 후 행동률 · 실제 후속 수리 포착률</p>
<p class="note">모의평가 결과와 현장 효과는 분리합니다. 실제 이동량과 후속 30일 수리 기록을 연결해 같은 예측 목표의 기준선과 다시 비교합니다. [1, 2, 3]</p>`)}
<h2>마무리 멘트 · 약 30초</h2>
<div class="script"><p>이번 프로젝트에서는 수리 이력을 함께 보고 처리하는 기능에, 이동량을 반영한 점검 안내와 비교 평가 체계를 더했습니다. 다음에는 기관에서 기록 누락과 입력시간이 줄어드는지, 같은 점검 여력으로 확인할 대상을 더 잘 찾는지 측정하겠습니다. 성동에서 확인한 운영 결과를 다음 기관의 도입 근거로 만들겠습니다. 이용자의 기기가 멈추기 전에 필요한 점검으로 연결하는 것이 저희의 목표입니다.</p></div>
<p class="note">08~10장 멘트 합계 약 115초이며 화면 전환에 따라 달라집니다. 07장의 거리 단위와 입력 구분은 6쪽대로 수정합니다. 심사 상태·제출일은 발표 당일 각 스토어에서 확인할 항목이며, 여기서는 확인되지 않은 배포 성과를 넣지 않았습니다.</p>
${footer(3)}</section>
<section class="page">
${head('기술 백업 / 모델과 근거', '무엇을 예측했고,<br>무엇을 검증했는가', '실제 기록의 간격 회귀와 모의자료의 30일 수리 발생 모형은 별도 실험입니다.')}
<h2>1. 기존 수리 자료에서 확인한 한계 [2]</h2>
<p class="small">Firebase에서 추출한 원본 136건 중 날짜 오류 1건·미분류 1건을 제외해 <b>134건, 기기 21대, 반복 수리 간격 93쌍</b>을 분석했습니다. 기록의 현장 사실 여부와 표시 없는 과거 테스트 자료는 완전히 판별하지 못했습니다. ‘검증된 사고 134건’으로 부르지 않습니다.</p>
<table class="tight"><tr><th>Ridge 간격 회귀 평가</th><th>회귀 MAE</th><th>학습 자료 중앙값</th></tr><tr><td>초기 평가 · 7쌍 / 3대</td><td>12.770일</td><td>17.489일</td></tr><tr><td>확장 탐색 · 45쌍 / 10대</td><td>24.134일</td><td>23.412일</td></tr></table>
<p class="note">초기 오차 감소 약 27%는 확장 평가에서 유지되지 않았습니다. 고장일을 보장할 근거는 없습니다. 새 모형과 예측 대상·자료가 다르므로 MAE와 아래 Brier를 개선 전후 점수처럼 비교하지 않습니다.</p>
<h2>2. 이동량을 포함한 로지스틱 회귀 [1]</h2>
<p class="small"><b>목표:</b> 관측 다음 날부터 30일 이내 같은 부위의 수리 기록 발생 여부.<br><b>입력:</b> 직전 30일 거리, 마지막 수리 후 경과일, 이전 수리 횟수, 부위.<br><b>부위:</b> 타이어·바퀴, 제동장치, 배터리. 공통 모형에 각 기기의 값을 넣습니다.</p>
<p class="small">120대 × 3부위 × 6개 월말 시점 = <b>2,160개 관측</b>. 96대·1,728개로 학습하고 별도 24대·432개로 평가했습니다. 미래 수리를 입력에서 제외하고, 기기 단위로 학습·평가를 분리했습니다. L2 규제 0.002, 학습률 0.15, 800회 갱신을 사용했습니다.</p>
<table class="tight"><tr><th>모형</th><th>Brier ↓</th><th>AUC ↑</th><th>87개 내 포착</th></tr><tr><td>학습 발생률 상수</td><td>${fixed(e.constant.brier,4)}</td><td>0.500</td><td>순위 비교 제외</td></tr><tr><td>수리 이력 + 부위</td><td>${fixed(h.brier,4)}</td><td>${fixed(h.auc)}</td><td>${hc}개</td></tr><tr><td>이동량 + 수리 이력 + 부위</td><td>${fixed(m.brier,4)}</td><td>${fixed(m.auc)}</td><td>${mc}개</td></tr></table>
<p class="small">이력 모형 대비 Brier 오차 <b>${reduction}% 감소</b>. AUC는 수리 발생 관측을 더 높은 순서에 두는 정도이며 ‘정확도 66.4%’가 아닙니다. 기기 단위 2,000회 재표집의 Brier 감소량 95% 구간은 <b>0.0029~0.0111</b>입니다.</p>
<div class="decision small"><b>확신의 범위</b><br>생성 규칙에 이동량과 수리 발생의 관계를 넣었습니다. 따라서 개선은 그 가정을 모형이 포착한 결과이며, 실제 관계를 새로 발견한 증거는 아닙니다. 95% 구간도 이 가상 표본 내부의 변동만 다룹니다. 79개 수리 발생 관측 중 54개가 우선 확인 범위 밖에 남아 있어 낮은 점수를 안전 판정에 사용할 수 없습니다.</div>
${footer(4)}</section>
<section class="page">
${head('실행 백업 / 확산 설계', '기관 한 곳이 실제로<br>계속 사용할 조건을 만듭니다', '아래 일정·수치는 실행 제안입니다. 확보한 계약, 확정 예산 또는 달성 실적이 아닙니다.')}
<h2>도입 제안의 대상과 제공 범위</h2>
<table class="tight"><tr><th style="width:21%">구분</th><th>제안</th></tr><tr><td>운영 주체</td><td>복지관 또는 수리센터의 실무 책임자. 수리 기록과 검증 절차를 업무에 적용할 사람을 먼저 지정합니다.</td></tr><tr><td>도입·비용 협의</td><td>운영기관 의사결정자와 사업을 관리하는 지자체 담당 부서. 계약 방식·예산 사용 가능 여부·데이터 관리 책임을 별도로 확인합니다.</td></tr><tr><td>초기 제공 묶음</td><td>기존 대장 이관 양식, QR 기기 식별, 역할별 교육, 기관별 권한·지원 기준 설정, 검증 결과 내보내기와 운영 지원.</td></tr><tr><td>지속 운영안</td><td>기관 단위 유지관리 협약을 우선 검토합니다. 서버·백업, 장애 대응, 담당자 변경 교육의 원가와 책임을 확인한 뒤 범위와 비용을 제시합니다. 가격은 아직 확정하지 않습니다.</td></tr></table>
<h2>첫 추가 기관 실증 · 제안 일정 8주</h2>
<table class="tight"><tr><th>시기</th><th>실행</th><th>남길 결과</th></tr><tr><td>1~2주</td><td>기존 업무 관찰, 데이터·권한 협의</td><td>누락률·입력시간 기준값, 책임자</td></tr><tr><td>3~4주</td><td>일부 기기 이관, 교육, 이중 대조</td><td>이관 오류·정산 차이 수정 기록</td></tr><tr><td>5~8주</td><td>대상 업무에서 반복 사용, 주간 점검</td><td>완결률·시간 변화·반려 사유</td></tr></table>
<p class="small"><b>다음 기관 확대 조건:</b> 필수 항목 완결률 95% 이상, 대상 수리 업무의 80% 이상을 4주 연속 기록하는 것을 협의 목표로 제안합니다. 권한 분리 검사 통과와 미해결 정산 불일치 0건을 확인하고, 입력시간은 도입 전후의 비교 가능한 사례로 측정합니다. 목표값은 기관과 합의할 값이지 현재 성과가 아닙니다.</p>
<h2>왜 이 경로인가</h2>
<p class="small">지정업체 방식에서는 신청·적격 확인·수리업체 안내가 행정 절차와 연결됩니다. 수원시의회 공식 회의록에서도 이 구조를 확인할 수 있습니다. 따라서 업체 한 곳의 도입만으로 모든 지역의 이용자 정보나 예산에 접근할 수 있다고 가정하지 않습니다. [5]</p>
<p class="small">경기도재활공학서비스연구지원센터는 수리기관 간담회를 운영하고, 담당 업무에 수리 관리시스템을 명시합니다. 광역 확산은 기존 시스템과의 중복 입력·데이터 교환 가능성을 먼저 검토하고 실증 기관 소개와 표준 항목 자문을 요청하는 방식이 적절합니다. 이는 공개 자료를 바탕으로 한 제안이며 협약 실적이 아닙니다. [6]</p>
<div class="decision small"><b>예측 기능은 별도 승인 단계</b><br>운영 기능 도입과 예측값의 실제 노출을 분리합니다. 이동량을 새로 모은다면 30일 입력과 후속 30일 결과에 첫 완결 관찰창 약 60일이 필요합니다. 8주 종료가 예측 검증 완료를 뜻하지 않으며, 자료가 더 생기지 않으면 통합 기록·일반 점검 안내로 운영 범위를 유지합니다.</div>
${footer(5)}</section>
<section class="page">
${head('정합성 점검 / 질문 대응', '발표에서 오해받기 쉬운<br>숫자와 표현을 정리합니다', '성과를 약하게 말할 필요는 없습니다. 성과의 단위를 정확히 말해야 질문에도 버틸 수 있습니다.')}
<p class="small"><b>07장 권장 제목:</b> 이동량과 수리 이력을 부위별 점검 안내에 연결했습니다<br>거리 예시와 충격·관리 팁의 구분은 아래 기준으로 수정합니다.</p>
<table class="tight"><tr><th style="width:30%">현재 표현</th><th>권장 수정</th></tr>
<tr><td>550건을 활용한 모델</td><td>550건은 팀이 제시한 수기 대장 정리 실적. 이번 분석은 추출 자료 134건. 두 자료의 항목별 대응은 확인 전이므로 학습 건수로 합산하지 않습니다. [2, 4]</td></tr>
<tr><td>일주일 60km / 180km</td><td><b>최근 30일 60km / 180km</b>. 두 예시 모두 이용일 24일입니다. [1]</td></tr>
<tr><td>이동량·충격·날씨 예측</td><td>현재 모형 입력에는 충격·날씨가 없습니다. GPS 거리와 수리 이력 모형, 규칙 기반 관리 팁, 외부 센서 결합 계획을 구분합니다.</td></tr>
<tr><td>상위 20% = 고장 확률 20%</td><td>상위 20%는 순위 평가의 확인 규모입니다. 앱의 20%·40% 안내 구간과 다르며, 앱 구간도 현장 검증 전 시연 규칙입니다.</td></tr>
<tr><td>성동구 도입 완료</td><td>‘성동 협력 현장 중심 개발·시범 적용’. 전 구 단위 계약과 상시 운영 실적을 확인한 경우에만 ‘도입 완료’를 사용합니다.</td></tr>
<tr><td>양대 스토어 배포 / 심사 중</td><td>스토어별 상태·확인일을 분리합니다. 초안의 2026.11.11은 검토일 11.10보다 미래입니다. 확인하지 않은 제출일·심사 상태는 본문에서 제외합니다.</td></tr>
<tr><td>25개 자치구 조사 / 3명 센서</td><td>조사표·수집 기간·실제 연결 여부를 제시할 수 있을 때 사용합니다. 모형의 학습 규모나 공식 도입 기관 수에 합산하지 않습니다.</td></tr></table>
<h2>질문에 답하는 짧은 문장</h2>
<h3>“가상자료인데 어떤 의미가 있나요?”</h3>
<p class="small">현장 성능을 입증한 자료는 아닙니다. 다만 실제와 같은 기록 구조에서 과거 입력을 만들고, 미래 결과와 비교하며, 결과를 점검 요청으로 연결하는 기능을 확인했습니다. 이후 실제 자료로 같은 비교를 수행할 수 있습니다.</p>
<h3>“기존 회귀보다 좋아진 건가요?”</h3>
<p class="small">기존 실험은 수리 간격, 새 실험은 30일 내 수리 발생을 다룹니다. 두 점수를 직접 비교하지 않습니다. 새 실험 안에서는 같은 자료·평가 기기로 이동량을 뺀 경우와 넣은 경우를 비교했습니다.</p>
<h3>“수리하면 안전해졌다고 보여주나요?”</h3>
<p class="small">안전을 판정하지 않습니다. 예시에서 바퀴 수리 후 출력은 ${pct(scenarios[1].parts[0].probability)}%에서 ${pct(scenarios[2].parts[0].probability)}%로만 변합니다. 조치 반영은 확인했지만 충분한 민감도와 현장 효과는 추가 검토해야 합니다. 증상이 있으면 점수와 무관하게 점검합니다.</p>
<h3>“데이터를 더 못 모으면 확산도 못 하나요?”</h3>
<p class="small">기관의 수리 기록·검증·지원금 관리 기능부터 적용할 수 있습니다. 실제 예측 성능 검증은 자료 제공과 관찰 여건이 마련될 때 진행하며, 그전에는 점검 안내를 고장 예보로 판매하지 않습니다.</p>
${footer(6)}</section>
<section class="page sources">
${head('출처와 사용 안내', '수치는 재현 가능하게,<br>계획은 계획으로 제시합니다', '내부 근거는 프로젝트 루트 기준 경로입니다. 개인정보 원본과 테스트 계정 정보는 포함하지 않았습니다.')}
<p><span class="source-title">[1] 이동량 결합 모형의 직접 계산 근거</span><br><code>packages/domain-workflows/src/mobility-demo.js</code><br><code>output/pdf/mobility-maintenance-evidence.json</code><br><code>docs/evidence/EVD-20261106-002-mobility-longitudinal-evaluation.md</code><br><span class="small">고정 seed 20261105. 이 원고 생성 시 평가 함수를 다시 실행해 저장된 수치와 일치함을 확인했습니다. 관측 2,160개, 평가 432개, 우선 확인 87개, 포착 18개와 25개. 이동량 모형 테스트 4개 통과.</span></p>
<p><span class="source-title">[2] 기존 수리 자료 분석</span><br><code>docs/reports/FINAL_PRESENTATION_PREDICTION_PLAN_2026-10-22.md</code><br><code>docs/evidence/EVD-20261022-001-repair-prediction-audit.json</code><br><span class="small">134건·21대·93쌍, 초기 7쌍 및 확장 45쌍의 간격 회귀 결과. 이번 원고 작업에서 Firebase 원본을 다시 조회하거나 새로운 현장 자료로 재평가하지 않았습니다.</span></p>
<p><span class="source-title">[3] 기능과 해석 범위</span><br><code>docs/evidence/EVD-20261106-003-report-interpretation.md</code><br><code>docs/evidence/EVD-20261106-004-ppt-capture.md</code><br><span class="small">역할별 화면과 연결 흐름의 개발·시연 근거입니다. 역할별 로컬 녹화만으로 실제 운영 환경의 동시 동기화나 행정 효과를 입증하지 않습니다. 새 모형의 별도 실기기·출시 상태도 이 문서에서 인증하지 않습니다.</span></p>
<p><span class="source-title">[4] 사용자 제공 발표 초안과 자료 목록</span><br><span class="small">업로드한 「발표자료 수정할 부분 (dragged).pdf」의 08~10장과 대화에 제공한 전체 본문.<br><code>docs/data/LEGACY_DATA_INVENTORY.md</code><br>550건은 제공받은 과거 정리 실적입니다. 보유 분석 자료와의 연결을 입증하는 전체 대조표는 이번에 확인하지 못했습니다. 외부 미팅·협약 실적은 발표자의 증빙 확인이 필요합니다.</span></p>
<p><span class="source-title">[5] 지정업체와 행정 절차의 연결</span><br><a href="https://council.suwon.go.kr/viewer/minutes.do?uid=13280">수원시의회 · 2024년도 보건복지위원회 행정사무감사 회의록</a><br><span class="small">동·구청 신청, 적격 여부 심사, 수리업체 안내에 대한 담당 부서 설명을 참고했습니다. 지역마다 동일한 절차라는 주장이나 25개 자치구 분류의 근거로 사용하지 않았습니다.</span></p>
<p><span class="source-title">[6] 광역 수리기관 네트워크와 기존 관리체계</span><br><a href="https://atrac.or.kr/notice/new__notice.html?bmain=view&uid=166">경기도재활공학서비스연구지원센터 · 2026년 수리기관 간담회 안내</a><br><a href="https://www.atrac.or.kr/company/organization.html">경기도재활공학서비스연구지원센터 · 조직도·담당 업무</a><br><span class="small">공식 공지와 수리 관리시스템 담당 업무를 확인해 연계 경로를 제안했습니다. 해당 기관이 수리수리마수리 도입·협력을 승인했다는 뜻은 아닙니다. 외부 자료 확인일 2026.11.10.</span></p>
<div class="decision small"><b>사용 방법</b><br>1~3쪽의 ‘슬라이드 본문’만 기존 PPT 08~10장에 옮깁니다. 발표 멘트는 발표자 노트, 4~7쪽은 질문 대응 자료로 사용합니다. 6쪽의 07장 교정도 반영하면 기능 설명과 실험 조건이 일치합니다. 편집 가능한 동명 HTML에는 동일한 전체 원고가 들어 있습니다.</div>
${footer(7)}</section></html>`;

const stem = 'seoul-impact-model-expansion-copy-2026-11-10';
await writeFile(resolve(out, `${stem}.html`), html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } });
  await page.goto(`file://${resolve(out, `${stem}.html`)}`);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.locator('.page').evaluateAll(nodes => nodes.map((n, i) => {
    const footer = n.querySelector('footer').getBoundingClientRect();
    const bodyChildren = [...n.children].filter(c => c.tagName !== 'FOOTER');
    const contentBottom = Math.max(...bodyChildren.map(c => c.getBoundingClientRect().bottom));
    return { page: i + 1, width: n.clientWidth, contentWidth: n.scrollWidth, height: n.clientHeight, contentHeight: n.scrollHeight, footerClearance: footer.top - contentBottom };
  }));
  if (overflow.some(p => p.contentWidth > p.width + 1 || p.contentHeight > p.height + 1 || p.footerClearance < 12)) throw new Error(`MANUSCRIPT_OVERFLOW ${JSON.stringify(overflow)}`);
  await page.pdf({ path: resolve(out, `${stem}.pdf`), printBackground: true, preferCSSPageSize: true });
  for (let i = 0; i < 7; i++) await page.locator('.page').nth(i).screenshot({ path: resolve(qa, `browser-page-${i + 1}.png`) });
  await writeFile(resolve(qa, 'layout.json'), JSON.stringify(overflow, null, 2));
  console.log(JSON.stringify({ pdf: resolve(out, `${stem}.pdf`), html: resolve(out, `${stem}.html`), pages: 7, selected, historyCaptured: hc, fullCaptured: mc, brierReductionPercent: reduction, layout: overflow }, null, 2));
} finally { await browser.close(); }
