import { expect, test } from '@playwright/test';
import { DemoOperationsRepository } from '../../apps/console/src/data/productOperationsRepository';

test('shares blue actions with mobile, visits every operations tab, and reflows at phone width', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('button', { name: '＋ 새 수리 요청', exact: true })).toHaveCSS('background-color', 'rgb(20, 107, 192)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 247, 251)');
  const navigation = page.locator('.side-nav .nav-item');
  const count = await navigation.count();
  expect(count).toBeGreaterThanOrEqual(9);
  for (let index = 0; index < count; index++) {
    await navigation.nth(index).click();
    await expect(navigation.nth(index)).toHaveClass(/active/);
    await expect(page.locator('h1').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.locator('h1').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px console overflow`).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('labels research fixture explicitly in demo without granting production validity @research-fixture', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_RESEARCH_FIXTURE !== '1', 'Runs only against an isolated explicit demo-source server.');
  await page.goto('/');
  await page.getByRole('button', { name: '이동 데이터 분석' }).click();
  await page.getByText('기관 수리 기록 연구 분석', { exact: true }).click();
  await expect(page.getByText('데모 연구 fixture · 운영 유효성 아님')).toBeVisible();
  await expect(page.locator('.repair-analysis-stats article')).toHaveCount(3);
  await expect(page.getByRole('tab', { name: '분석 결과', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '점검 안내 방식', exact: true }).click();
  await expect(page.getByLabel('확인된 근거')).toBeVisible();
  await expect(page.getByText('이용자별 이동 요약')).toBeVisible();
});

test('keeps unmanaged or invalid research unavailable without affecting operations @managed-research', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_RESEARCH_GUARD !== '1', 'Runs against an isolated local-firebase fixture server, never the production site.');
  const demo = new DemoOperationsRepository();
  const [dashboard, users, devices, repairs, ledger, inspections, partners, reports, services] = await Promise.all([
    demo.loadDashboard(), demo.listUsers(), demo.listDevices(), demo.listRepairs(), demo.listLedger(), demo.listInspections(), demo.listPartners(), demo.listReports(), demo.listServices(),
  ]);
  const tenantId = 'research-test-tenant';
  const ready = { tenantId, status: 'ready', inventoryVersion: 'not-a-verified-production-inventory', datasetSha256: 'fcca04571746290c4d1e0e5b2d6a1a3b8615d123a873868718abc3ce36e26f25', artifactIds: ['existing-repair-evidence'] };
  const cases = [undefined, { ...ready, tenantId: 'foreign-tenant' }, { ...ready, status: 'blocked' }, { ...ready, status: 'invalidated' }, { ...ready, status: 'unknown' }, { ...ready, datasetSha256: 'a'.repeat(64) }, ready];
  let research: unknown = undefined;
  let requests = 0;
  await page.route('**/api/local-firebase-snapshot', async (route) => {
    requests += 1;
    await route.fulfill({ json: { dashboard, users, devices, repairs, ledger, inspections, partners, reports, services, ...(research === undefined ? {} : { research_analysis: research }) } });
  });
  for (const [index, projection] of cases.entries()) {
    await test.step(`unavailable validity case ${index}`, async () => {
      research = projection;
      await page.goto('/');
      await expect(page.getByRole('button', { name: /수리 운영 5/ })).toBeVisible();
      await page.getByRole('button', { name: '이동 데이터 분석' }).click();
      const panel = page.getByRole('region', { name: '연구 분석 자료 상태' });
      await expect(panel).toContainText('분석 자료를 사용할 수 없습니다.');
      await expect(page.locator('.repair-analysis-stats')).toHaveCount(0);
      await expect(page.getByRole('tab', { name: '분석 결과', exact: true })).toHaveCount(0);
      await expect(page.getByText('이용자별 이동 요약')).toBeVisible();
      await page.getByRole('button', { name: /수리 운영 5/ }).click();
      await expect(page.getByRole('heading', { name: '수리 운영', exact: true })).toBeVisible();
    });
  }
  expect(requests).toBeGreaterThan(cases.length);
});

test.describe('institution console web presentation and repair operations', () => {
  test('renders the operating overview without exposing raw trip paths', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('img', { name: '수리수리마수리 로고' })).toBeVisible();
    await expect(page.getByText('수리수리마수리', { exact: true })).toBeVisible();
    await expect(page.getByText('성동구장애인종합복지관', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('성동구장애인종합복지관 통합 운영')).toBeVisible();
    await expect(page.getByRole('heading', { name: /기관 담당자님, 오늘 업무를 확인하세요|오늘 할 일/ }).first()).toBeVisible();
    await expect(page.getByText(/기기|사용자|수리|점검|보고서/).first()).toBeVisible();
    await expect(page.getByText(/원본 이동경로|원시 위치|좌표/)).toHaveCount(0);
    await expect(page.getByText(/발표|합성|SYNTHETIC/)).toHaveCount(0);
    await expect(page).toHaveScreenshot('console-overview.png', {
      animations: 'disabled',
    });
  });

  test('opens repair operations and keeps empty submissions honest', async ({ page }) => {
    await page.goto('/');

    const repairNavigation = page.getByRole('button', { name: /수리 운영 5/ });
    await expect(repairNavigation).toBeVisible();
    await repairNavigation.click();

    await expect(page.getByRole('heading', { name: '수리 운영' })).toBeVisible();
    await expect(page.getByText('WORKFLOW · REVISION 1')).toBeVisible();
    await expect(page.getByRole('button', { name: '파트너 배정하기' })).toBeDisabled();
    await page.getByLabel('수리소 ID 필수').selectOption('station-hanmaeum');
    await page.getByLabel('담당 수리사 Firebase UID 필수').selectOption('demo-repairer-kim');
    await expect(page.getByRole('button', { name: '파트너 배정하기' })).toBeEnabled();
    await expect(page).toHaveScreenshot('console-repairs.png', {
      animations: 'disabled',
    });
    await page.getByRole('button', { name: '파트너 배정하기' }).click();
    await expect(page.getByText('파트너 배정 단계로 변경되었습니다.')).toBeVisible();
    await expect(page.getByText('수리사 처리 대기')).toBeVisible();
    await expect(page.getByText(/발표|합성|SYNTHETIC/)).toHaveCount(0);
  });

  test('records center verification and subsidy execution as two projection-backed steps', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /수리 운영 5/ }).click();
    await page.getByRole('button', { name: /등받이 고정 레버 교체/ }).click();

    await expect(page.getByText('센터 검증 · 지원금 집행')).toBeVisible();
    await expect(page.getByLabel('검증 및 집행 순서')).toContainText('1 · 센터 검증');
    await expect(page.getByLabel('검증 및 집행 순서')).toContainText('2 · projection 확인');
    await expect(page.getByLabel('검증 및 집행 순서')).toContainText('3 · 지원금 집행');
    await page.getByLabel('수리 결과를 확인했습니다.').check();
    await page.getByLabel('청구 금액을 확인했습니다.').check();
    await page.getByLabel('지원금 적격성을 확인했습니다.').check();
    await expect(page.getByRole('button', { name: '검증 후 집행 요청' })).toBeEnabled();
    await expect(page).toHaveScreenshot('console-repair-authority-review.png', { animations: 'disabled' });

    await page.getByRole('button', { name: '검증 후 집행 요청' }).click();
    await expect(page.getByText('센터 검증과 지원금 집행을 각각 기록하고 최신 원장을 확인했습니다.')).toBeVisible();
    await expect(page.getByText('지원금 집행 원장까지 확인되었습니다.')).toBeVisible();
    await expect(page.getByText('projection revision 5 · center_verified')).toBeVisible();
    await page.getByRole('button', { name: '지원금 원장' }).first().click();
    await expect(page.getByText('성동구 기관 담당자')).toBeVisible();
  });

  test('opens a device record with verified repair history and operational actions', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /기기 관리 5/ }).click();
    await expect(page.getByRole('heading', { name: '기기 관리' })).toBeVisible();
    await page.getByRole('button', { name: 'MR-2208 상세 보기' }).click();

    await expect(page.getByRole('heading', { name: '기기 타임라인' })).toBeVisible();
    await expect(page.getByText('타이어 점검을 완료했어요')).toBeVisible();
    await expect(page.getByRole('button', { name: /예방점검 열기/ })).toBeVisible();
    await expect(page.getByText(/원본 이동경로|원시 위치|좌표/)).toHaveCount(0);
    await expect(page).toHaveScreenshot('console-device-timeline.png', {
      animations: 'disabled',
    });
  });

  test('keeps guardian information inside beneficiary work detail and repairers under their institution', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: '이용자 관리' }).click();
    await expect(page.getByRole('heading', { name: '이용자 관리' })).toBeVisible();
    await expect(page.getByLabel('이용자 정렬')).toHaveValue('name');
    await expect(page.locator('.user-directory-row').first().locator('.user-name-cell strong')).toHaveText('김정자');
    const beneficiary = page.locator('.data-row').filter({ hasText: '박정호' });
    await expect(beneficiary.locator('.avatar')).toHaveCount(0);
    await expect(beneficiary).not.toContainText('MOB-23991');
    await beneficiary.click();
    await expect(page.getByRole('dialog', { name: '박정호' })).toContainText('박민지 · 딸');
    await expect(page.getByRole('dialog', { name: '박정호' })).toContainText('010-****-2048');
    await expect(page.getByRole('dialog', { name: '박정호' })).toContainText('현재 배정 기기를 기준으로 집계합니다.');
    await expect(page.getByRole('dialog', { name: '박정호' })).toContainText('MOB-23991');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('5 / 5명 표시')).toBeVisible();
    await page.getByLabel('이용자 정렬').selectOption('recentRepair');
    await expect(page.getByLabel('이용자 정렬')).toHaveValue('recentRepair');
    await page.getByLabel('이용자 정렬').selectOption('registered');
    await expect(page.getByLabel('이용자 정렬')).toHaveValue('registered');

    await page.getByRole('button', { name: /파트너 3/ }).click();
    const institution = page.locator('.data-row').filter({ hasText: '따뜻한바퀴 수리센터' });
    await expect(institution).toContainText('박민수');
    await expect(institution).not.toContainText('장유진');
  });

  test('separates inspection evidence, abstention, and operational next action', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /예방점검 4/ }).click();
    await expect(page.getByRole('heading', { name: '예방점검' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '근거별 검토함' })).toBeVisible();
    await expect(page.getByText('우선순위 예측이 아닙니다')).toBeVisible();
    await page.getByRole('button', { name: /이경자 · MOB-23874/ }).click();
    await expect(page.getByText('판단 유보', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('판정 시점 거리 요약')).toBeVisible();
    await expect(page.getByText(/고장 시점이나 안전을 보증하지 않습니다/)).toBeVisible();
    await expect(page.getByText(/원본 이동경로|원시 위치|좌표|고장 확률/)).toHaveCount(0);
    await expect(page).toHaveScreenshot('console-inspection-evidence.png', {
      animations: 'disabled',
    });
  });

  test('shows the GPS collection and beneficiary mobility analysis workspace', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: '이동 데이터 분석' }).click();
    await expect(page.getByRole('heading', { name: '이동 데이터 분석' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '사용량 변화에 따른 부위별 점검 안내' })).toBeVisible();
    await expect(page.getByText('예시 기록 · 실제 GPS와 분리')).toBeVisible();
    await expect(page.getByText('27.4%', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '평소 이용', exact: true }).click();
    await expect(page.getByText('14.1%', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '수리 후', exact: true }).click();
    await expect(page.getByText('26.6%', { exact: true })).toBeVisible();
    await expect(page.getByText('이용자별 이동 요약')).toBeVisible();
    await page.getByLabel('이동량 집계 기간').selectOption('7');
    await page.getByLabel('이동 요약 이용자 검색').fill('김정자');
    await page.getByRole('button', { name: '요약 보기', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('최근 7일');
    await page.getByRole('button', { name: '집계·접근 기준 보기' }).click();
    await expect(page.getByText(/원본 이동 경로와 좌표는 표시하지 않으며/)).toBeVisible();
    await expect(page.getByText(/발표|합성|SYNTHETIC/)).toHaveCount(0);
    await expect(page).toHaveScreenshot('console-mobility-analytics.png', { animations: 'disabled' });
  });

  test('shows report-level synthetic baseline comparison without individual actions', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: '보고서', exact: true }).click();
    await expect(page.getByRole('heading', { name: '보고서', exact: true })).toBeVisible();
    await expect(page.getByText('분석 검증 중 · 운영 적용 보류')).toBeVisible();
    await expect(page.getByText('FIXED INTERVAL')).toBeVisible();
    await expect(page.getByText('CUMULATIVE DISTANCE')).toBeVisible();
    await expect(page.getByText('KAPLAN–MEIER')).toBeVisible();
    await expect(page.getByText('TRAIN CURVE / RULE')).toBeVisible();
    await expect(page.getByText('TEST METRICS')).toBeVisible();
    await expect(page.getByText('R11 · CALIBRATION READINESS')).toBeVisible();
    await expect(page.getByText('전체 판단 유보')).toBeVisible();
    await expect(page.getByText('검증 표본 부족')).toHaveCount(2);
    await expect(page.getByText('기준선 학습 근거 부족')).toBeVisible();
    await expect(page.getByText('실제 기기 위험도, 현장 calibration, 개별 운영 조치가 아닙니다.')).toBeVisible();
    await expect(page.getByText('R12 · EVIDENCE-GROUNDED REPORT')).toBeVisible();
    await expect(page.getByText('LLM 사용 안 함 · deterministic fallback')).toBeVisible();
    await expect(page.getByLabel('보고서 실행 상태')).toContainText('Fallback');
    await expect(page.getByLabel('보고서 실행 상태')).toContainText('사람 검토대기');
    await expect(page.getByLabel('보고서 실행 상태')).toContainText('발행 상태잠김');
    await expect(page.getByText('미발행', { exact: true })).toBeVisible();
    await expect(page.getByText('근거 연결됨')).toHaveCount(5);
    await expect(page.getByText('FACT-R11-FALLBACK-POLICY')).toBeVisible();
    await expect(page.getByText('CONTROLLER / ABSTENTION')).toBeVisible();
    await expect(page.getByText('판단 유보', { exact: true })).toBeVisible();
    await expect(page.getByText(/MOB-|박정호|이경자|윤옥순|최민수/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /새 보고서|필터|내보내기/ })).toHaveCount(0);
    await expect(page.getByText(/발표|합성|SYNTHETIC/)).toHaveCount(0);
    await expect(page).toHaveScreenshot('console-reports-baseline-comparison.png', {
      animations: 'disabled',
    });
    await page.getByText('R12 · EVIDENCE-GROUNDED REPORT').scrollIntoViewIfNeeded();
    await expect(page).toHaveScreenshot('console-reports-grounded-evidence.png', { animations: 'disabled' });
  });
});
