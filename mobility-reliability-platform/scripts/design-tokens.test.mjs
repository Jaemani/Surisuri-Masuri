import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

const tokens = JSON.parse(readFileSync(new URL('../packages/design-tokens/tokens.json', import.meta.url)));
const linear = (channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
const luminance = (hex) => {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => linear(parseInt(channel, 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test('brand matches supplied blue/navy logo family; actions are blue, never teal', () => {
  for (const name of ['brandBlue', 'primary', 'primaryPressed']) {
    const [r, g, b] = tokens[name].slice(1).match(/../g).map((channel) => parseInt(channel, 16));
    assert(b > g && g > r, `${name} must remain in the logo blue family`);
  }
  assert.equal(tokens.brandNavy, tokens.ink);
  assert(!Object.keys(tokens).some((name) => /teal|purple/i.test(name)));
});

for (const [foreground, background] of [
  ['onPrimary', 'primary'], ['onPrimary', 'primaryPressed'], ['ink', 'surface'],
  ['muted', 'surface'], ['muted', 'canvas'], ['faint', 'surface'],
  ['faint', 'canvas'], ['faint', 'primarySoft'], ['faint', 'subtle'],
  ['primary', 'primarySoft'], ['success', 'successSoft'],
  ['warning', 'warningSoft'], ['danger', 'dangerSoft'],
]) test(`${foreground} on ${background} meets 4.5:1 text contrast`, () => {
  assert(contrast(tokens[foreground], tokens[background]) >= 4.5,
    `${foreground}/${background}: ${contrast(tokens[foreground], tokens[background]).toFixed(2)}`);
});

test('generated CSS cannot drift from shared JSON', () => {
  execFileSync(process.execPath, [new URL('./generate-design-tokens.mjs', import.meta.url).pathname, '--check']);
});

test('mobile and console consume the same token source rather than independent palettes', () => {
  const mobile = readFileSync(new URL('../apps/mobile/src/product/components/ProductUi.tsx', import.meta.url), 'utf8');
  const consoleMain = readFileSync(new URL('../apps/console/src/main.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../apps/console/src/styles.css', import.meta.url), 'utf8');
  assert(mobile.includes('packages/design-tokens/tokens.json'));
  assert(consoleMain.includes("import './brand-tokens.css'"));
  assert(css.includes('--blue: var(--color-primary)'));
  assert(!/colors\.teal\b|colors\.tealDark\b|colors\.tealWash\b/.test(mobile));
});
