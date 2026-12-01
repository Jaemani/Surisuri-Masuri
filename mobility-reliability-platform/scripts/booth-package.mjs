import './retired-booth-guard.mjs';
import './booth-assets.mjs';
import { chromium } from '@playwright/test';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = resolve('artifacts/booth');
const destination = resolve('apps/mobile/dist/booth/qr');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve(source, 'print.html')).href);
  await page.pdf({ path: resolve(source, '수리수리마수리-부스-QR.pdf'), format: 'A4', printBackground: true });
} finally { await browser.close(); }
await mkdir(destination, { recursive: true });
// Explicit allowlist: never copy credentials, private artifacts, or test traces.
const files = ['print.html', 'links.json', '수리수리마수리-부스-QR.pdf',
  ...['user', 'repairer', 'console', 'device-mr-2208'].flatMap((id) => [`${id}.png`, `${id}.svg`])];
for (const file of files) await copyFile(resolve(source, file), resolve(destination, file));
console.log(`Packaged ${files.length} public QR handoff files`);
