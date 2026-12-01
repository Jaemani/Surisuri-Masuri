// Mechanical crop/resize of the owner's supplied artwork; no redraw or generation.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const sharp = require(process.env.LOGO_SHARP_MODULE ?? 'sharp');
const source = resolve('../surisuri-masuri-logo.png');
mkdirSync('apps/console/src/assets', { recursive: true });
const wordmark = await sharp(source).extract({ left: 190, top: 345, width: 880, height: 535 }).png().toBuffer();
const symbol = await sharp(source).extract({ left: 355, top: 345, width: 470, height: 370 }).resize(760, 760, { fit: 'contain', background: '#ffffff' }).extend({ top: 132, bottom: 132, left: 132, right: 132, background: '#ffffff' }).removeAlpha().png().toBuffer();
await sharp(wordmark).toFile('apps/mobile/assets/service-logo.png');
await sharp(symbol).resize(256,256).toFile('apps/console/src/assets/service-symbol.png');
for(const target of ['apps/mobile/assets/icon.png','apps/mobile/assets/adaptive-icon.png','apps/mobile/assets/favicon.png','apps/mobile/ios/app/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png']) await sharp(symbol).resize(target.endsWith('favicon.png') ? 96 : 1024).toFile(target);
console.log('Approved artwork converted: RGB 1024px icon, service wordmark and dashboard symbol.');
