import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const out = resolve('artifacts/product-materials/2026-11-06');
await mkdir(join(out, 'details'), { recursive: true });
const b = await chromium.launch();
const shots = [];
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
  await p.goto('http://127.0.0.1:19137');
  await p.getByRole('button', { name: '이동 데이터 분석', exact: true }).click();
  for (const [key, label] of [['usual', '평소 이용'], ['increased', '이동량 증가'], ['after-repair', '수리 후']]) {
    await p.getByRole('button', { name: label, exact: true }).click();
    await p.getByRole('region', { name: '이동량 기반 점검 안내' }).screenshot({ path: join(out, `details/console-model-${key}.png`) });
    shots.push({ file: `details/console-model-${key}.png`, caption: `대시보드 분석 패널 확대 · ${label}` });
  }
  await p.close();
  const m = await b.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
  await m.goto('http://127.0.0.1:19136/?role=user');
  await m.getByRole('button', { name: '점검·관리', exact: true }).click();
  const model = m.getByTestId('mobility-prediction-demo');
  await model.waitFor();
  const bounds = await model.boundingBox();
  // Fit the actual component in a tall responsive viewport, without DOM restyling.
  await m.setViewportSize({ width: 430, height: Math.ceil(bounds.height) + 350 });
  for (const [key, label] of [['usual', '평소 이용'], ['increased', '이동량 증가'], ['after-repair', '수리 후']]) {
    await m.getByRole('radio', { name: label, exact: true }).click();
    await model.screenshot({ path: join(out, `details/user-model-${key}.png`) });
    shots.push({ file: `details/user-model-${key}.png`, caption: `모바일 분석 컴포넌트 전체 · ${label} (긴 화면 상세)` });
  }
  await writeFile(join(out, 'details.json'), JSON.stringify(shots, null, 2));
} finally { await b.close(); }
console.log(`Detail screenshots: ${shots.length}`);
