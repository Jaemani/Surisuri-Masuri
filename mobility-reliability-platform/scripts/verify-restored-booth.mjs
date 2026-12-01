// Explicit, read-only public restoration check; does not rebuild or publish.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium, webkit, expect } from '@playwright/test';

const output = 'artifacts/private/booth-restoration-20261016';
await mkdir(output, { recursive: true });
const results = [];
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  if (!existsSync(launcher.executablePath())) {
    results.push({ engine, status: 'not-run', reason: 'Matching Playwright browser executable is not installed.' });
    console.log(`${engine}: not run (browser executable missing)`);
    continue;
  }
  const browser = await launcher.launch();
  try {
    for (const role of ['user', 'repairer', 'console']) {
      const url = role === 'console' ? 'https://surisuri-booth-console.web.app/' : `https://surisuri-booth.web.app/?role=${role}`;
      const page = await browser.newPage({ viewport: role === 'console' ? { width: 1440, height: 1024 } : { width: 390, height: 844 } });
      const errors = [], failures = [], externalApi = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) failures.push(response.status()); });
      page.on('request', request => {
        const target = new URL(request.url());
        if (/^https?:$/.test(target.protocol) && target.origin !== new URL(url).origin && !['fonts.googleapis.com', 'fonts.gstatic.com'].includes(target.hostname)) externalApi.push(target.origin);
      });
      const response = await page.goto(url);
      assert.equal(response.status(), 200);
      assert.match(response.headers()['content-security-policy'], /connect-src 'self'/);
      assert.match(response.headers()['x-robots-tag'], /noindex/);
      if (role === 'user') {
        await expect(page.getByRole('heading', { name: '안녕하세요, 김정자님' })).toBeVisible();
        await page.getByRole('button', { name: '내 기기', exact: true }).click();
        await expect(page.getByText('기기 타임라인', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: '수리', exact: true }).click();
        await expect(page.getByRole('button', { name: '새 수리 요청 작성' })).toBeVisible();
      } else if (role === 'repairer') {
        await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
        await page.getByRole('button', { name: '일정 정하기' }).click();
        await page.getByLabel('현장 기기 공개코드').fill('MR-2208');
        await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
      } else {
        await expect(page.getByText('성동구장애인종합복지관 통합 운영')).toBeVisible();
        await page.getByRole('button', { name: '이용자 관리' }).click();
        await expect(page.getByLabel('이용자 정렬')).toHaveValue('name');
      }
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await page.screenshot({ path: `${output}/${engine}-${role}.png`, fullPage: true });
      assert.deepEqual(errors, [], `${engine}/${role} JavaScript errors`);
      assert.deepEqual(failures, [], `${engine}/${role} failed HTTP responses`);
      assert.deepEqual(externalApi, [], `${engine}/${role} external API requests`);
      results.push({ engine, role, url, status: 'pass', pageErrors: errors.length, failedHttpResponses: failures.length, externalApiRequests: externalApi.length });
      console.log(`${engine}/${role}: pass`);
      await page.close();
    }
  } finally { await browser.close(); }
}
await writeFile(`${output}/verification.json`, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
