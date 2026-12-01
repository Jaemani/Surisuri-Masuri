import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';

// Local demo repositories only. No Firebase credentials or production requests.
const mobile = process.env.CAPTURE_MOBILE_URL || 'http://127.0.0.1:19136';
const consoleUrl = process.env.CAPTURE_CONSOLE_URL || 'http://127.0.0.1:19137';
for (const url of [mobile, consoleUrl]) {
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Local capture only');
}
const out = resolve(process.env.CAPTURE_OUTPUT || 'artifacts/product-materials/2026-11-06');
const only = process.env.CAPTURE_ROLE;
const manifest = { institution: '성동구장애인종합복지관', capturedAt: new Date().toISOString(), source: 'Local isolated mock repositories; mobile web, not native iOS', screenshots: [], videos: [], checks: [] };
await mkdir(join(out, 'screenshots'), { recursive: true });
await mkdir(join(out, 'videos'), { recursive: true });
await mkdir(join(out, 'raw'), { recursive: true });
const browser = await chromium.launch({ headless: true, slowMo: 110 });
const sleep = (ms = 1000) => new Promise((r) => setTimeout(r, ms));

async function take(role, viewport, flow) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: role === 'console' ? 1 : 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', recordVideo: { dir: join(out, 'raw'), size: viewport } });
  const page = await context.newPage();
  const errors = [], chapters = [], requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/firestore.googleapis.com|cloudfunctions.net|run.app|identitytoolkit.googleapis.com/.test(request.url())) requests.push(request.url());
  });
  let start = Date.now();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = async (name) => { await button(name).click(); await sleep(850); };
  const scroll = async (delta = 480) => {
    await page.mouse.move(viewport.width * .65, viewport.height * .6);
    // Multiple small wheel steps keep a continuous, readable scroll in recordings.
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, delta / 8); await sleep(65); }
    await sleep(750);
  };
  const top = async () => {
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      for (const el of document.querySelectorAll('*')) {
        if (el.scrollTop > 0 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) el.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    await sleep(800);
  };
  const align = async (locator) => {
    await locator.evaluate((el) => {
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (parent.scrollHeight > parent.clientHeight + 20 && ['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) {
          parent.scrollBy({ top: el.getBoundingClientRect().top - parent.getBoundingClientRect().top - 20, behavior: 'smooth' }); return;
        }
      }
      window.scrollBy({ top: el.getBoundingClientRect().top - 20, behavior: 'smooth' });
    });
    await sleep(900);
  };
  const shot = async (name, caption, focus) => {
    if (focus) { await focus.scrollIntoViewIfNeeded(); await sleep(700); }
    await sleep(800);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${role} horizontal overflow`).toBe(true);
    const file = `screenshots/${role}-${name}.png`;
    await page.screenshot({ path: join(out, file), animations: 'disabled' });
    const seconds = +((Date.now() - start) / 1000).toFixed(1);
    manifest.screenshots.push({ role, file, caption, seconds });
    chapters.push({ seconds, caption });
    console.log(`${role}: ${caption}`);
    await sleep(1400);
  };
  try {
    await page.goto(role === 'console' ? consoleUrl : `${mobile}/?role=${role}`, { waitUntil: 'networkidle' });
    await page.locator('h1,[role="heading"]').first().waitFor();
    start = Date.now();
    await sleep(1200);
    await flow({ page, button, click, scroll, top, align, shot });
    expect(errors, `${role} JS errors`).toEqual([]);
    expect(requests, `${role} must not access real Firebase`).toEqual([]);
    manifest.checks.push({ role, runtimeErrors: errors, productionRequests: requests, status: 'passed' });
    await sleep(1600);
  } catch (error) {
    await page.screenshot({ path: join(out, `${role}-failure.png`) });
    throw error;
  } finally {
    const video = page.video();
    await context.close();
    const raw = join(out, 'raw', `${role}.webm`);
    await rename(await video.path(), raw);
    const mp4 = join(out, 'videos', `${role}-continuous.mp4`);
    execFileSync('ffmpeg', ['-y', '-i', raw, '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], { stdio: 'ignore' });
    manifest.videos.push({ role, file: `videos/${role}-continuous.mp4`, viewport, chapters });
    await writeFile(join(out, `manifest-${role}.json`), JSON.stringify({ ...manifest, screenshots: manifest.screenshots.filter((s) => s.role === role), videos: manifest.videos.filter((v) => v.role === role), checks: manifest.checks.filter((c) => c.role === role) }, null, 2));
  }
}

const user = async ({ page, click, scroll, top, align, shot }) => {
  await expect(page.getByRole('heading', { name: '안녕하세요, 김정자님' })).toBeVisible();
  await shot('01-home', '이용자 홈 · 수리 진행 및 이동 기록');
  await scroll(440); await shot('02-home-support', '홈 아래 구성 · 지원금과 빠른 메뉴');
  for (const [tab, name, caption] of [
    ['수리', '03-repairs', '수리 도움 · 진행 상태와 방문 일정'],
    ['점검·관리', '04-maintenance', '점검·관리 · 먼저 살펴볼 부위'],
    ['내 기기', '05-device', '내 기기 · 검증된 수리 이력'],
    ['복지지원', '06-support', '복지지원 · 지원금과 신청 안내'],
    ['설정·알림', '07-settings', '설정 · 계정과 지원 메뉴'],
  ]) { await click(tab); await top(); await shot(name, caption); await scroll(320); }
  await click('도움말 보기'); await shot('08-help', '실제 도움말 · 로그인과 위치 권한'); await click('도움말 닫기');
  await click('점검·관리'); await top();
  await page.getByRole('heading', { name: '이동량 기반 점검 예측' }).scrollIntoViewIfNeeded();
  await page.getByRole('radio', { name: '평소 이용', exact: true }).click();
  await align(page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await shot('09-model-usual', '새 기능 · 평소 이동량 60km 조건', page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await page.getByRole('radio', { name: '이동량 증가', exact: true }).click();
  await align(page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await shot('10-model-increased', '새 기능 · 이동량 180km에서 부위별 안내 변화', page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await scroll(440); await shot('11-model-parts', '이동량과 수리 이력에 따른 부위별 참고값');
  await page.getByRole('radio', { name: '수리 후', exact: true }).click();
  await align(page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await shot('12-model-after-repair', '새 기능 · 수리한 부위만 이력 갱신', page.getByRole('heading', { name: '이동량 기반 점검 예측' }));
  await click('이동·수리 데이터 보기'); await scroll(450); await shot('13-model-evidence', '예측 입력 근거 · 일별 이동과 수리 이력');
  await page.getByRole('button', { name: '제동장치 점검 안내 보기', exact: true }).click();
  await shot('13b-part-care', '부위별 관리 · 수리 이력에 맞는 점검 안내', page.getByRole('heading', { name: '제동장치 점검 안내', exact: true }));
  await page.getByRole('radio', { name: '오래 쉬었어요', exact: true }).click();
  await page.getByRole('checkbox', { name: '최근 비를 맞았어요', exact: true }).click();
  await shot('13c-pattern-care', '사용 패턴·날씨에 맞는 관리 팁', page.getByRole('heading', { name: '비를 맞았을 때', exact: true }));
  await page.getByRole('button', { name: '타이어·바퀴 상담 요청', exact: true }).click();
  await expect(page.getByRole('heading', { name: '수리 요청 내용' })).toBeVisible();
  await shot('14-repair-form', '점검 안내에서 수리 상담으로 연결');
  await page.getByLabel('증상 상세 설명').fill('최근 외출이 늘었고 오른쪽 바퀴에서 소리가 나요. 타이어 마모 상태를 확인하고 싶어요.');
  await page.getByRole('radio', { name: '복지관 수리비 지원 신청' }).click();
  await page.getByLabel('예상 수리비').fill('120000');
  await click('입력 내용 확인');
  await expect(page.getByRole('heading', { name: '보내기 전 확인해 주세요' })).toBeVisible();
  await top(); await shot('15-repair-review', '요청 내용과 지원금 신청 검토');
  await click('확인하고 보내기');
  await expect(page.getByText('최근 외출이 늘었고 오른쪽 바퀴에서 소리가 나요. 타이어 마모 상태를 확인하고 싶어요.')).toBeVisible();
  await top(); await shot('16-repair-created', '수리 요청 접수 완료');
  await click('홈'); await top(); await shot('17-home-final', '요청 후 홈으로 돌아오기');
};

const repairer = async ({ page, click, scroll, top, shot }) => {
  await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
  await shot('01-jobs', '수리자 · 오늘의 작업과 처리 단계');
  await scroll(450); await shot('02-jobs-lower', '작업 목록 전체 구성'); await top();
  await click('일정 정하기'); await shot('03-job-detail', '김정자 이용자 · 기기와 요청 내용 확인');
  await page.getByLabel('현장 기기 공개코드').fill('MR-2208');
  await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
  await shot('04-device-verified', '공개코드로 현장 기기 일치 확인', page.getByLabel('현장 기기 공개코드'));
  await click('방문 일정 확정'); await click('30분 뒤');
  await shot('05-schedule', '방문 일정 선택 및 확인');
  await click('이 일정으로 확정'); await top(); await shot('06-scheduled', '방문 일정 확정');
  await click('현장 확인 후 작업 시작'); await shot('07-working', '현장 작업 시작');
  await click('비용 입력 및 제출');
  await page.getByRole('radio', { name: '작업 항목 1 브레이크', exact: true }).click();
  await page.getByRole('radio', { name: '작업 항목 1 교체', exact: true }).click();
  await page.getByLabel('작업 항목 1 금액', { exact: true }).fill('85000');
  await shot('08-cost-entry', '부위·작업·금액을 구조화해 기록');
  await page.getByRole('button', { name: '작업 항목 추가' }).click(); await sleep(850);
  await page.getByRole('radio', { name: '작업 항목 2 배터리', exact: true }).click();
  await page.getByLabel('작업 항목 2 수량', { exact: true }).fill('2');
  await page.getByLabel('작업 항목 2 금액', { exact: true }).fill('30000');
  await expect(page.getByText('115,000원', { exact: true })).toBeVisible();
  await shot('09-cost-total', '복수 작업 항목과 총 청구 금액', page.getByText('115,000원', { exact: true }));
  await click('입력 내용 검토'); await top();
  await expect(page.getByRole('heading', { name: '제출 전 확인' })).toBeVisible();
  await shot('10-submit-review', '제출 전 작업 결과 검토');
  await scroll(430); await shot('10b-review-items', '제출할 작업 항목과 금액 최종 확인');
  await scroll(400); await click('이 내용으로 제출');
  await expect(page.getByText('복지관 검증을 기다리고 있어요')).toBeVisible();
  await top(); await shot('11-submitted', '복지관 검증 대기 · 수리 결과 제출 완료');
};

const institution = async ({ page, click, scroll, top, shot }) => {
  await expect(page.getByText('성동구장애인종합복지관', { exact: true }).first()).toBeVisible();
  const nav = async (pattern) => { await page.locator('.side-nav').getByRole('button', { name: pattern }).click(); await sleep(1000); await top(); };
  await shot('01-overview', '복지관 · 오늘의 업무와 운영 현황'); await scroll(520); await shot('02-overview-lower', '통합 운영 · 수리 및 점검 업무');
  await nav(/이용자 관리/); await shot('03-beneficiaries', '이용자 관리 · 이름 중심 목록과 정렬');
  await page.getByLabel('이용자 정렬').selectOption('recentRepair'); await sleep();
  await page.getByLabel('이용자 정렬').selectOption('registered'); await sleep();
  await page.getByLabel('이용자 정렬').selectOption('name');
  await page.locator('.user-directory-row').filter({ hasText: '김정자' }).click();
  await shot('04-beneficiary-detail', '이용자 상세 · 보호자 정보와 소유 기기'); await page.keyboard.press('Escape');
  await nav(/기기 관리/); await shot('05-devices', '기기 관리 · 이용자와 기기의 연결');
  await click('MR-2208 상세 보기'); await shot('06-device-timeline', '기기 상세 · 검증된 수리 타임라인');
  await nav(/수리 운영/); await shot('07-repair-operations', '수리 운영 · 기관 배정과 진행 단계');
  await page.getByLabel('수리소 ID 필수').selectOption('station-hanmaeum');
  await page.getByLabel('담당 수리사 Firebase UID 필수').selectOption('demo-repairer-kim');
  await click('파트너 배정하기');
  await expect(page.getByText('파트너 배정 단계로 변경되었습니다.')).toBeVisible();
  await shot('08-assignment', '복지관에서 소속 수리기관·담당자 배정');
  await page.getByRole('button', { name: /등받이 고정 레버 교체/ }).click();
  for (const label of ['수리 결과를 확인했습니다.', '청구 금액을 확인했습니다.', '지원금 적격성을 확인했습니다.']) await page.getByLabel(label).check();
  await shot('09-authority-review', '기관의 수리 결과·청구·지원금 검증');
  await click('검증 후 집행 요청');
  await expect(page.getByText('지원금 집행 원장까지 확인되었습니다.')).toBeVisible();
  await shot('10-authority-complete', '검증 완료 · 지원금 집행 원장 확인');
  await nav(/예방점검/); await shot('11-inspections', '예방점검 · 근거별 검토함');
  await page.getByRole('button', { name: /이경자 · MOB-23874/ }).click(); await shot('12-inspection-evidence', '점검 근거와 판단 보류 사유');
  await nav('이동 데이터 분석'); await click('평소 이용'); await shot('13-mobility-usual', '새 기능 · 이동량과 부위별 수리 이력 결합');
  await click('이동량 증가'); await shot('14-mobility-increased', '새 기능 · 이동량 증가 조건에서 점검 안내 변화');
  await click('수리 후'); await shot('15-mobility-after-repair', '새 기능 · 부위별 수리 이력 반영');
  await scroll(600); await shot('16-mobility-trends', '이동 거리 추이와 이용자별 요약');
  await page.getByLabel('이동량 집계 기간').selectOption('7');
  await page.getByLabel('이동 요약 이용자 검색').fill('김정자');
  await click('요약 보기'); await shot('17-mobility-person', '기간·이용자 필터와 이동 요약', page.getByRole('status'));
  await nav('지원금 원장'); await shot('18-ledger', '지원금 원장 · 지급과 잔액 추적');
  await nav(/파트너/); await shot('19-partners', '파트너 · 수리기관과 소속 수리자');
  await nav('보고서'); await shot('20-reports', '보고서 · 검증 결과와 운영 적용 범위');
  await scroll(550); await shot('21-report-evidence', '보고서의 비교 지표와 검증 근거');
  await nav('오늘 할 일'); await shot('22-overview-final', '업무 완료 후 기관 홈');
};

try {
  if (!only || only === 'user') await take('user', { width: 430, height: 932 }, user);
  if (!only || only === 'repairer') await take('repairer', { width: 430, height: 932 }, repairer);
  if (!only || only === 'console') await take('console', { width: 1920, height: 1080 }, institution);
  await writeFile(join(out, only ? `manifest-${only}.json` : 'manifest.json'), JSON.stringify(manifest, null, 2));
} finally { await browser.close(); }
console.log(`Materials: ${out}`);
