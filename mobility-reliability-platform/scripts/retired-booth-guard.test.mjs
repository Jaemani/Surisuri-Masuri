import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
for (const script of ['retired-booth-guard.mjs', 'build-booth.mjs', 'booth-assets.mjs', 'booth-package.mjs', 'booth-smoke.mjs', 'capture-approved-booth.mjs']) {
  test(`${script} refuses execution before booth work`, () => {
    const result = spawnSync(process.execPath, [`scripts/${script}`], { cwd: root, encoding: 'utf8', env: { ...process.env, BOOTH_MOBILE_URL: 'http://127.0.0.1:9', BOOTH_CONSOLE_URL: 'http://127.0.0.1:9' }, timeout: 10_000 });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /BOOTH_RETIRED/);
  });
}
test('retired Firebase config cannot select a public hosting target', () => {
  const config = JSON.parse(readFileSync(new URL('../firebase.booth.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.hosting, []);
  assert.equal(config._retiredAt, '2026-10-15');
});
test('QR and capture source no longer contain live booth addresses', () => {
  for (const script of ['booth-assets.mjs', 'capture-approved-booth.mjs']) {
    assert.doesNotMatch(readFileSync(new URL(script, import.meta.url), 'utf8'), /https?:\/\/surisuri-booth(?:-console)?\.(?:web\.app|firebaseapp\.com)/);
  }
});
