import { expect, test } from '@playwright/test';

test('keeps the GPS stop action inside its card on narrow phones', async ({ page }) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?role=user');
    await page.getByRole('button', { name: '이동 기록 시작', exact: true }).click();
    const stop = page.getByRole('button', { name: 'GPS 끄고 이동 마치기', exact: true });
    await expect(stop).toBeVisible();
    const bounds = await stop.evaluate((button) => {
      const child = button.getBoundingClientRect();
      const parent = button.parentElement!.parentElement!.getBoundingClientRect();
      const status = button.previousElementSibling!.getBoundingClientRect();
      return { left: child.left - parent.left, right: parent.right - child.right, belowStatus: child.top - status.bottom };
    });
    expect(bounds.left, `${width}px stop action left edge`).toBeGreaterThanOrEqual(-1);
    expect(bounds.right, `${width}px stop action right edge`).toBeGreaterThanOrEqual(-1);
    expect(bounds.belowStatus, `${width}px stop action has a separate row`).toBeGreaterThanOrEqual(8);
    await stop.scrollIntoViewIfNeeded();
    await expect(stop).toBeInViewport();
    await stop.click();
    await expect(page.getByText('이동을 마쳤어요', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 이동에서 저장된 GPS 좌표가 없어요.')).toBeVisible();
  }
});

test('uses shared logo-blue actions and keeps all beneficiary tabs inside narrow viewports', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?role=user');
    await expect(page.getByRole('button', { name: '이동 기록 시작', exact: true })).toHaveCSS('background-color', 'rgb(20, 107, 192)');
    for (const tab of ['홈', '수리', '점검·관리', '내 기기', '복지지원', '설정·알림']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await expect(page.getByRole('button', { name: tab, exact: true })).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px ${tab} overflow`).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test.describe('mobile web visual preview', () => {
  test('connects personal maintenance, aggregate fallback, tips, and a prefilled repair request', async ({ page }) => {
    await page.goto('/?role=user');
    await page.getByRole('button', { name: '점검·관리', exact: true }).click();
    await expect(page.getByRole('heading', { name: '먼저 살펴볼 부위' })).toBeVisible();
    await page.getByRole('button', { name: '타이어·바퀴 점검 안내 보기', exact: true }).click();
    await expect(page.getByRole('heading', { name: '타이어·바퀴 점검 안내', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '제동장치 점검 안내 보기', exact: true }).click();
    await expect(page.getByRole('heading', { name: '제동장치 점검 안내' })).toBeVisible();
    await expect(page.getByText('이 부위의 수리 이력이 1건 있어요.')).toBeVisible();
    await expect(page.getByText('약 30일', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: '타이어·바퀴', exact: true }).click();
    await expect(page.getByText('기관 기록 참고', { exact: true })).toBeVisible();
    await expect(page.getByText('약 45일', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: '배터리', exact: true }).click();
    await expect(page.getByText('비교할 반복 수리 기록이 충분하지 않아 시기 계산은 보류해요.')).toBeVisible();
    await page.getByRole('radio', { name: '오래 쉬었어요' }).click();
    await expect(page.getByRole('heading', { name: '오랜만에 사용하기 전' })).toBeVisible();
    await page.getByRole('checkbox', { name: '최근 비를 맞았어요' }).click();
    await expect(page.getByRole('heading', { name: '비를 맞았을 때' })).toBeVisible();
    await page.getByRole('checkbox', { name: '지금 이 부위에 이상이 느껴져요' }).click();
    await expect(page.getByText('현재 이상 확인', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '배터리 점검·수리 요청' }).click();
    await expect(page.getByRole('heading', { name: '수리 요청 내용' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '배터리·충전' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('증상 상세 설명')).toHaveValue('');
    await page.getByLabel('증상 상세 설명').fill('충전 후에도 평소보다 주행 거리가 많이 줄었어요');
    await page.getByRole('radio', { name: '지원 없이 상담' }).click();
    await page.getByRole('button', { name: '입력 내용 확인' }).click();
    await expect(page.getByRole('heading', { name: '보내기 전 확인해 주세요' })).toBeVisible();
    await page.getByRole('button', { name: '확인하고 보내기' }).click();
    await expect(page.getByText('충전 후에도 평소보다 주행 거리가 많이 줄었어요')).toBeVisible();
    await page.getByRole('button', { name: '점검·관리', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: '최근 비를 맞았어요' })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('radio', { name: '선택 안 함' })).toHaveAttribute('aria-checked', 'true');
  });
  test('opens real help content without advertising unimplemented notifications', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '설정·알림' }).click();
    await expect(page.getByText('알림 받기', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '도움말 보기' }).click();
    await expect(page.getByRole('heading', { name: '로그인이 안 돼요' })).toBeVisible();
    await expect(page.getByText('위치 권한은 이동 기록에 사용합니다. 수리 요청과 수리 이력 확인에는 위치 권한이 필요하지 않습니다.')).toBeVisible();
    await page.getByRole('button', { name: '도움말 닫기' }).click();
    await expect(page.getByRole('heading', { name: '로그인이 안 돼요' })).toHaveCount(0);
  });
  test('opens the repairer QR link directly and resets after refresh', async ({ page }) => {
    await page.goto('/?role=repairer');
    await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
    await page.getByRole('button', { name: '일정 정하기' }).click();
    await page.getByLabel('현장 기기 공개코드').fill('MR-2208');
    await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
    await expect(page.getByRole('button', { name: '일정 정하기' })).toBeVisible();
    await page.goto('/?role=user');
    await expect(page.getByRole('heading', { name: '안녕하세요, 김정자님' })).toBeVisible();
  });

  test('renders and completes the primary recording state transition', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: '안녕하세요, 김정자님' })).toBeVisible();
    await expect(page.getByText('진행 중인 수리', { exact: true })).toBeVisible();
    await expect(page.getByText('오른쪽 바퀴에서 소리가 나요')).toBeVisible();
    await expect(page.getByText('남은 수리 지원금', { exact: true })).toBeVisible();
    await expect(page.getByText('이동 사용량 기록', { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-home.png', { animations: 'disabled' });

    await page.getByRole('button', { name: '이동 기록 시작' }).click();
    await expect(page.getByText('이동 사용량을 기록하고 있어요')).toBeVisible();
    await expect(page.getByRole('button', { name: 'GPS 끄고 이동 마치기', exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-recording.png', { animations: 'disabled' });
    await page.getByRole('button', { name: 'GPS 끄고 이동 마치기', exact: true }).click();
    await expect(page.getByText('이동을 마쳤어요', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 이동에서 저장된 GPS 좌표가 없어요.')).toBeVisible();
    await expect(page.getByText('휴대폰에 안전하게 보관됨', { exact: false })).toBeVisible();
  });

  test('covers repair request, support, and repairer workspaces', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: '수리', exact: true }).click();
    await expect(page.getByText('수리 도움', { exact: true })).toBeVisible();
    await expect(page.getByText('오른쪽 바퀴에서 소리가 나요')).toBeVisible();
    await expect(page.getByText('따뜻한바퀴 수리센터')).toBeVisible();
    await page.getByRole('button', { name: '새 수리 요청 작성' }).click();
    await expect(page.getByRole('heading', { name: '수리 요청 내용' })).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-repair-intake.png', { animations: 'disabled', fullPage: true });
    await page.getByRole('radio', { name: '브레이크' }).click();
    await page.getByLabel('증상 상세 설명').fill('어제부터 브레이크가 늦게 잡히고 소리가 나요');
    await page.getByRole('radio', { name: '복지관 수리비 지원 신청' }).click();
    await page.getByLabel('예상 수리비').fill('120000');
    await page.getByRole('button', { name: '입력 내용 확인' }).click();
    await expect(page.getByRole('heading', { name: '보내기 전 확인해 주세요' })).toBeVisible();
    await expect(page.getByText('신청 · 120,000원')).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-repair-review.png', { animations: 'disabled', fullPage: true });
    await page.getByRole('button', { name: '수정하기' }).click();
    await page.getByRole('button', { name: '진행 중인 요청으로 돌아가기' }).click();

    await page.getByRole('button', { name: '복지지원' }).click();
    await expect(page.getByRole('button', { name: '복지지원' })).toHaveAttribute('aria-label', '복지지원');
    await expect(page.getByText('전동보장구 수리 지원금')).toBeVisible();

    await page.getByRole('button', { name: '내 기기' }).click();
    await expect(page.getByRole('heading', { name: '내 기기' })).toBeVisible();
    await expect(page.getByText('기기 타임라인', { exact: true })).toBeVisible();
    await expect(page.getByText('브레이크 수리 · 수리 항목 1개')).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-device-timeline.png', { animations: 'disabled', fullPage: true });

    await page.getByRole('button', { name: '설정·알림' }).click();
    await expect(page.getByRole('button', { name: '설정·알림' })).toHaveAttribute('aria-label', '설정·알림');
    await page.getByRole('button', { name: '개발용 역할 전환' }).click();
    await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
    await expect(page.getByText('처리할 작업')).toBeVisible();
    await expect(page.getByText('김정자', { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-repairer-list.png', { animations: 'disabled', fullPage: true });
    await page.getByRole('button', { name: '일정 정하기' }).click();
    await expect(page.getByRole('heading', { name: '오른쪽 바퀴 소음 점검' })).toBeVisible();
    await expect(page.getByText('MR-2208', { exact: true })).toBeVisible();
    await expect(page.getByText('지원금 잔액 없이', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '기기 코드 확인 필요' })).toBeDisabled();
    await page.getByLabel('현장 기기 공개코드').fill('mr-2208');
    await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-repairer-workspace.png', { animations: 'disabled', fullPage: true });
    await page.getByRole('button', { name: '방문 일정 확정' }).click();
    await expect(page.getByRole('heading', { name: '방문 일정 선택' })).toBeVisible();
    await expect(page.getByText('Android와 iPhone에서는 기기의 날짜·시간 선택기가 열립니다.')).toBeVisible();
    await page.getByRole('button', { name: '30분 뒤' }).click();
    await expect(page).toHaveScreenshot('mobile-repairer-schedule.png', { animations: 'disabled', fullPage: true, mask: [page.getByTestId('repairer-schedule-summary')] });
    await page.getByRole('button', { name: '이 일정으로 확정' }).click();
    await expect(page.getByText('현장 확인 후 작업을 시작하세요')).toBeVisible();
    await page.getByRole('button', { name: '현장 확인 후 작업 시작' }).click();
    await expect(page.getByText('작업을 마치면 결과를 제출하세요')).toBeVisible();
    await page.getByRole('button', { name: '비용 입력 및 제출' }).click();
    await page.getByRole('radio', { name: '작업 항목 1 브레이크' }).click();
    await page.getByRole('radio', { name: '작업 항목 1 교체' }).click();
    await page.getByLabel('작업 항목 1 금액').fill('85000');
    await page.getByRole('button', { name: '작업 항목 추가' }).click();
    await page.getByRole('radio', { name: '작업 항목 2 배터리' }).click();
    await page.getByLabel('작업 항목 2 수량').fill('2');
    await page.getByLabel('작업 항목 2 금액').fill('30000');
    await expect(page.getByText('115,000원')).toBeVisible();
    await page.getByRole('button', { name: '입력 내용 검토' }).click();
    await expect(page.getByRole('heading', { name: '제출 전 확인' })).toBeVisible();
    await expect(page.getByText('작업 항목 2건')).toHaveCount(0);
    await expect(page.getByText('2. 배터리 · 수리')).toBeVisible();
    await expect(page).toHaveScreenshot('mobile-repairer-submit-review.png', {
      animations: 'disabled',
      fullPage: true,
      mask: [page.getByTestId('repairer-job-schedule-summary')],
    });
    await page.getByRole('button', { name: '수정하기' }).click();
    await expect(page.getByLabel('작업 항목 2 금액')).toHaveValue('30000');
    await page.getByRole('button', { name: '입력 내용 검토' }).click();
    await page.getByRole('button', { name: '이 내용으로 제출' }).click();
    await expect(page.getByText('복지관 검증을 기다리고 있어요')).toBeVisible();
  });
});
