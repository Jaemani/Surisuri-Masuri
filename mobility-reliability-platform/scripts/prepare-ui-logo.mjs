import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const sharp=require(process.env.LOGO_SHARP_MODULE ?? 'sharp');
const source=process.argv[2];
if(!source)throw new Error('Provide the reviewed transparent logo PNG.');
const metadata=await sharp(source).metadata();
if(!metadata.hasAlpha)throw new Error('Transparent alpha required.');
await sharp(source).trim().png().toFile('apps/mobile/assets/service-logo-transparent.png');
// Keep just the pictorial mark above the wordmark for compact UI lockups.
const crop=await sharp(source).extract({left:Math.round(metadata.width*.22),top:Math.round(metadata.height*.25),width:Math.round(metadata.width*.49),height:Math.round(metadata.height*.38)}).png().toBuffer();
const symbol=await sharp(crop).trim().resize(160,160,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
await sharp(symbol).toFile('apps/mobile/assets/service-symbol-transparent.png');
await sharp(symbol).toFile('apps/console/src/assets/service-symbol-transparent.png');
console.log('Transparent UI artwork prepared; app-store opaque icon unchanged.');
