import './retired-booth-guard.mjs';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const output = resolve('artifacts/booth');
await mkdir(output, { recursive: true });
const entries = [
  { id: 'user', label: '이용자', value: 'retired:surisuri-booth:user', description: '종료된 과거 체험. QR 재발급 금지.' },
  { id: 'repairer', label: '수리자', value: 'retired:surisuri-booth:repairer', description: '종료된 과거 체험. QR 재발급 금지.' },
  { id: 'console', label: '복지관 대시보드', value: 'retired:surisuri-booth-console', description: '종료된 과거 체험. QR 재발급 금지.' },
  { id: 'device-mr-2208', label: '기기 코드 MR-2208', value: 'MR-2208', description: '수리자 화면 안의 QR 스캐너로 읽는 기기 코드입니다. 웹사이트 링크가 아닙니다.' },
];
for (const entry of entries) {
  await QRCode.toFile(resolve(output, `${entry.id}.png`), entry.value, { width: 1200, margin: 4, errorCorrectionLevel: 'M' });
  await QRCode.toFile(resolve(output, `${entry.id}.svg`), entry.value, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' });
  const png = PNG.sync.read(await readFile(resolve(output, `${entry.id}.png`)));
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  if (decoded?.data !== entry.value) throw new Error(`QR decode failed: ${entry.id}`);
}
await writeFile(resolve(output, 'links.json'), JSON.stringify(entries, null, 2) + '\n');
await writeFile(resolve(output, 'print.html'), `<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>수리수리마수리 QR 체험</title>
<style>
@page { size: A4; margin: 15mm; } * { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #182d31; margin: 24px auto; max-width: 760px; }
h1 { font-size: 26px; margin: 0 0 8px; } p { line-height: 1.6; }
main { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
section { border: 1px solid #cbd5d7; border-radius: 12px; padding: 18px; text-align: center; break-inside: avoid; }
h2 { margin: 0; font-size: 22px; } img { width: 52mm; height: 52mm; max-width: 100%; }
a, code { color: #182d31; overflow-wrap: anywhere; font-size: 12px; } section p { font-size: 13px; }
footer { font-size: 12px; margin-top: 20px; } @media(max-width: 540px) { main { grid-template-columns: 1fr; } body { padding: 16px; } }
@media print { body { margin: 0; max-width: none; } main { grid-template-columns: 1fr 1fr; } }
</style>
<h1>수리수리마수리</h1><p>QR 스캔 한 번으로 전동보장구의 수리 이력을 잇는다</p>
<main>${entries.map((entry) => `<section><h2>${entry.label}</h2><img src="${entry.id}.png" alt="${entry.label} QR"><p>${entry.description}</p>${entry.value.startsWith('https:') ? `<a href="${entry.value}">${entry.value}</a>` : `<code>${entry.value}</code>`}</section>`).join('')}</main>
<footer>로그인·앱 설치 없이 체험할 수 있습니다. 실제 개인정보는 입력하지 마세요.<br>체험 내용은 실제 수리 접수로 전송되지 않으며, 새로고침하면 초기화됩니다. 대시보드는 노트북·태블릿을 권장합니다.</footer></html>`);
console.log(`Created and decoded ${entries.length} QR codes: ${output}`);
