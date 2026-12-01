import './retired-booth-guard.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const output = resolve('artifacts/approved-logo-screenshots');
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const manifest = { source: 'Public web booth screens, not native iOS screenshots', capturedAt: new Date().toISOString(), captures: [], errors: [] };
try {
  for (const [role, viewport] of [['user', {width:430,height:932}],['repairer',{width:430,height:932}],['console',{width:1440,height:1024}]]) {
    const url = role === 'console' ? 'retired:surisuri-booth-console' : `retired:surisuri-booth:${role}`;
    const page = await browser.newPage({ viewport, deviceScaleFactor: role === 'console' ? 1 : 3 });
    page.on('pageerror', error => manifest.errors.push({role,message:error.message}));
    await page.goto(url, { waitUntil:'networkidle' });
    await page.getByRole('img', {name:'수리수리마수리 로고'}).waitFor();
    await expect.poll(() => page.getByRole('img', {name:'수리수리마수리 로고'}).evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    const capture = async label => {
      await page.screenshot({path:resolve(output,`${role}-${label}.png`)});
      manifest.captures.push({role,label,url,file:`${role}-${label}.png`,viewport});
    };
    await capture('01-home');
    await page.screenshot({path:resolve(output,`${role}-full.png`),fullPage:true});
    if(role === 'user') {
      for(const [label,name] of [['02-repairs','수리'],['03-device','내 기기'],['04-support','복지지원'],['05-settings','설정·알림']]) {
        const button=page.getByRole('button',{name,exact:true});
        if(await button.count()){await button.click();await capture(label);}
      }
    }
    if(role === 'repairer') {
      const button=page.getByRole('button',{name:/일정 정하기|작업 열기|작업 계속하기|제출 내용 보기/}).first();
      if(await button.count()){await button.click();await capture('02-job');}
    }
    if(role === 'console') {
      for(const [index,name] of ['이용자 관리','기기 관리','수리 운영','예방점검','이동 데이터 분석','지원금 원장','파트너','보고서'].entries()) {
        await page.getByRole('button',{name:new RegExp(`^${name}`)}).first().click();
        await capture(`${String(index+2).padStart(2,'0')}-${['users','devices','repairs','inspections','mobility','subsidy','partners','reports'][index]}`);
      }
    }
    await page.close();
  }
  for (const role of ['user','repairer']) {
    const url=`retired:surisuri-booth:${role}`;
    const page=await browser.newPage({viewport:{width:1032,height:1376},deviceScaleFactor:2});
    await page.goto(url,{waitUntil:'networkidle'});
    await expect.poll(() => page.getByRole('img',{name:'수리수리마수리 로고'}).evaluate(image=>image.complete && image.naturalWidth>0)).toBe(true);
    const file=`${role}-tablet-home.png`;
    await page.screenshot({path:resolve(output,file)});
    manifest.captures.push({role,label:'tablet-home',url,file,viewport:{width:1032,height:1376}});
    await page.close();
  }
} finally {await browser.close();await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2));}
if(manifest.errors.length)throw new Error(JSON.stringify(manifest.errors));
console.log(`Captured ${manifest.captures.length} screens from deployed URLs without page errors.`);
