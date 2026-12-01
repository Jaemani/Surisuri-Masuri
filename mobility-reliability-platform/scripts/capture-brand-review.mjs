import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

// Local mock surfaces only. This is browser visual QA, not native GPS evidence.
const directory = 'artifacts/design-system-20261019';
mkdirSync(`${directory}/after`, { recursive: true });
mkdirSync(`${directory}/comparison`, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const shots = [];
async function capture(page, name) {
  const path = `${directory}/after/${name}.png`;
  await page.screenshot({ path, animations: 'disabled', fullPage: true });
  shots.push({ path, viewport: page.viewportSize(), density: 1 });
}
try {
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto('http://127.0.0.1:19006/?role=user');
  await mobile.getByRole('heading', { name: '안녕하세요, 김정자님' }).waitFor();
  const mobilePrimary = await mobile.getByRole('button', { name: '이동 기록 시작', exact: true }).evaluate((element) => getComputedStyle(element).backgroundColor);
  await capture(mobile, '01-mobile-home');
  await mobile.getByRole('button', { name: '수리', exact: true }).click();
  await mobile.getByText('수리 도움', { exact: true }).waitFor();
  await capture(mobile, '02-mobile-repairs');
  await mobile.goto('http://127.0.0.1:19006/?role=repairer');
  await mobile.getByRole('heading', { name: '오늘의 작업' }).waitFor();
  await capture(mobile, '03-mobile-repairer');

  const console = await browser.newPage({ viewport: { width: 1440, height: 1024 }, deviceScaleFactor: 1 });
  console.on('pageerror', (error) => errors.push(error.message));
  await console.goto('http://127.0.0.1:19007/');
  await console.getByRole('button', { name: /수리 운영 5/ }).waitFor();
  const consolePrimary = await console.getByRole('button', { name: '＋ 새 수리 요청', exact: true }).evaluate((element) => getComputedStyle(element).backgroundColor);
  // Match the earlier desktop reference crop; other captures can include scroll.
  await console.screenshot({ path: `${directory}/after/04-console-home.png`, animations: 'disabled' });
  shots.push({ path: `${directory}/after/04-console-home.png`, viewport: console.viewportSize(), density: 1 });
  await console.getByRole('button', { name: /수리 운영 5/ }).click();
  await console.getByRole('heading', { name: '수리 운영', exact: true }).waitFor();
  await console.screenshot({ path: `${directory}/after/05-console-repairs.png`, animations: 'disabled' });
  shots.push({ path: `${directory}/after/05-console-repairs.png`, viewport: console.viewportSize(), density: 1 });

  await mobile.setViewportSize({ width: 320, height: 844 });
  await mobile.goto('http://127.0.0.1:19006/?role=user');
  await mobile.getByRole('heading', { name: '안녕하세요, 김정자님' }).waitFor();
  await capture(mobile, '06-mobile-320-home');
  for (const width of [390, 1024]) {
    await console.setViewportSize({ width, height: 844 });
    await console.goto('http://127.0.0.1:19007/');
    await console.locator('h1').first().waitFor();
    await capture(console, `07-console-${width}-home`);
  }
  if (errors.length) throw new Error(`Browser page errors: ${JSON.stringify(errors)}`);
  if (mobilePrimary !== 'rgb(20, 107, 192)' || consolePrimary !== mobilePrimary) throw new Error('Primary action token mismatch');
  writeFileSync(`${directory}/capture.json`, JSON.stringify({ screenshots: shots, errors, mobilePrimary, consolePrimary, realGpsUsed: false, nativeProof: false }, null, 2));
} finally { await browser.close(); }

// Unscaled evidence pairs: left=before, right=after, identical pixels/density.
for (const name of ['01-mobile-home', '02-mobile-repairs', '03-mobile-repairer', '04-console-home', '05-console-repairs']) {
  const before = `${directory}/before/${name}.png`;
  if (!existsSync(before)) continue;
  const a = PNG.sync.read(readFileSync(before));
  const b = PNG.sync.read(readFileSync(`${directory}/after/${name}.png`));
  if (a.width !== b.width || a.height !== b.height) throw new Error(`Unmatched comparison dimensions: ${name}`);
  const pair = new PNG({ width: a.width + b.width + 24, height: a.height });
  pair.data.fill(255);
  PNG.bitblt(a, pair, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, pair, 0, 0, b.width, b.height, a.width + 24, 0);
  writeFileSync(`${directory}/comparison/${name}.png`, PNG.sync.write(pair));
  if (name === '04-console-home') {
    const focus = new PNG({ width: 624, height: 240 }); focus.data.fill(255);
    PNG.bitblt(a, focus, 0, 0, 300, 240, 0, 0);
    PNG.bitblt(b, focus, 0, 0, 300, 240, 324, 0);
    writeFileSync(`${directory}/comparison/console-brand-focus.png`, PNG.sync.write(focus));
  }
}
console.log(JSON.stringify({ captures: shots.length, comparisons: 5, output: directory, nativeProof: false }));
