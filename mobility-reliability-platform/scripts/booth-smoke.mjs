import './retired-booth-guard.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';

const mobile = process.env.BOOTH_MOBILE_URL ?? 'http://127.0.0.1:19106';
const consoleUrl = process.env.BOOTH_CONSOLE_URL ?? 'http://127.0.0.1:19107';
const output = resolve('artifacts/booth');
await mkdir(output, { recursive: true });
const results = [];
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch();
  try {
    for (const [role, url, viewport] of [
      ['user', `${mobile}/?role=user`, { width: 390, height: 844 }],
      ['repairer', `${mobile}/?role=repairer`, { width: 390, height: 844 }],
      ['console', consoleUrl, { width: 1440, height: 1024 }],
    ]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      const external = [];
      const fontRequests = [];
      const failures = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => {
        if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(url).origin) {
          const host = new URL(request.url()).hostname;
          if ((host === 'fonts.googleapis.com' && request.resourceType() === 'stylesheet') || (host === 'fonts.gstatic.com' && request.resourceType() === 'font')) fontRequests.push(request.url());
          else external.push(request.url());
        }
      });
      page.on('response', (response) => {
        if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
        if (/\.(ttf|woff2?)(\?|$)/.test(response.url()) && response.headers()['content-type']?.includes('text/html')) failures.push(`Font returned HTML: ${response.url()}`);
      });
      const response = await page.goto(url);
      assert.equal(response.status(), 200);
      if (url.startsWith('https:')) {
        assert.match(response.headers()['content-security-policy'], /connect-src 'self'/);
        assert.match(response.headers()['x-robots-tag'], /noindex/);
      }
      if (role === 'user') {
        await expect(page.getByRole('heading', { name: '안녕하세요, 김정자님' })).toBeVisible();
        await page.getByRole('button', { name: '내 기기' }).click();
        await expect(page.getByText('기기 타임라인', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: '수리', exact: true }).click();
        await page.getByRole('button', { name: '새 수리 요청 작성' }).click();
        await page.getByRole('radio', { name: '브레이크', exact: true }).click();
        await page.getByLabel('증상 상세 설명').fill('브레이크 점검을 요청합니다');
        await page.getByRole('radio', { name: '지원 없이 상담', exact: true }).click();
        await page.getByRole('button', { name: '입력 내용 확인' }).click();
        await page.getByRole('button', { name: '확인하고 보내기' }).click();
        await expect(page.getByText(/가까운 수리센터를 찾는 중/).first()).toBeVisible();
        await page.reload();
        await expect(page.getByText('오른쪽 바퀴에서 소리가 나요')).toBeVisible();
      } else if (role === 'repairer') {
        await expect(page.getByRole('heading', { name: '오늘의 작업' })).toBeVisible();
        await page.getByRole('button', { name: '일정 정하기' }).click();
        // Denied camera must still offer a working manual fallback.
        await page.evaluate(() => {
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => { throw new DOMException('denied', 'NotAllowedError'); } });
        });
        await page.getByRole('button', { name: 'QR 카메라로 확인' }).click();
        await page.getByRole('button', { name: '카메라 권한 요청' }).click();
        await expect(page.getByRole('alert')).toContainText('카메라를 사용할 수 없어요');
        if (engine === 'chromium') {
          const qr = 'data:image/png;base64,' + (await readFile(resolve(output, 'device-mr-2208.png'))).toString('base64');
          await page.evaluate(async (source) => {
            const image = new Image(); image.src = source; await image.decode();
            const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 640;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0, 640, 640);
            const stream = canvas.captureStream(10);
            window.__boothCamera = stream;
            window.__boothFrameTimer = setInterval(() => context.drawImage(image, 0, 0, 640, 640), 100);
            Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => stream });
          }, qr);
          await page.getByRole('button', { name: '카메라 권한 요청' }).click();
          await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
          assert.equal(await page.evaluate(() => window.__boothCamera.getTracks().every((track) => track.readyState === 'ended')), true);
          await page.evaluate(() => clearInterval(window.__boothFrameTimer));
        } else {
          await page.getByRole('button', { name: '수동 입력으로 돌아가기' }).click();
          await page.getByLabel('현장 기기 공개코드').fill('MR-2208');
          await expect(page.getByText('기기 코드가 일치합니다')).toBeVisible();
        }
      } else {
        await expect(page.getByText('성동구장애인종합복지관 통합 운영')).toBeVisible();
        await page.getByRole('button', { name: '이용자 관리' }).click();
        await expect(page.getByLabel('이용자 정렬')).toHaveValue('name');
      }
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: resolve(output, `${engine}-${role}.png`), fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${engine}/${role}: horizontal overflow`);
      if (role !== 'console') {
        await page.setViewportSize({ width: 320, height: 740 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${engine}/${role}: small-screen overflow`);
      }
      assert.deepEqual(errors, [], `${engine}/${role}: page errors`);
      assert.deepEqual(external, [], `${engine}/${role}: external API requests`);
      assert.deepEqual(failures, [], `${engine}/${role}: failed assets`);
      results.push({ engine, role, url, status: 'passed', externalApiRequests: 0, googleFontRequests: fontRequests.length, pageErrors: 0 });
      await page.close();
    }
    if (engine === 'chromium') {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(resolve(output, 'print.html')).href);
      await page.pdf({ path: resolve(output, '수리수리마수리-부스-QR.pdf'), format: 'A4', printBackground: true });
      await page.close();
    }
  } finally { await browser.close(); }
}
await writeFile(resolve(output, 'verification.json'), JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
