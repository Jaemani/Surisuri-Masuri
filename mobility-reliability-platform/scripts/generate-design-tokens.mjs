import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = new URL('../packages/design-tokens/tokens.json', import.meta.url);
const destination = new URL('../apps/console/src/brand-tokens.css', import.meta.url);
const tokens = JSON.parse(readFileSync(source, 'utf8'));
if (Object.entries(tokens).some(([name, value]) => !/^[a-z][A-Za-z]+$/.test(name) || !/^#[0-9A-F]{6}$/.test(value))) {
  throw new Error('Design tokens must be named six-digit uppercase RGB values.');
}
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const css = '/* Generated from packages/design-tokens/tokens.json. Do not edit values here. */\n:root {\n'
  + Object.entries(tokens).flatMap(([name, value]) => [
    `  --color-${kebab(name)}: ${value};`,
    `  --color-${kebab(name)}-rgb: ${value.slice(1).match(/../g).map((channel) => parseInt(channel, 16)).join(', ')};`,
  ]).join('\n')
  + '\n}\n';
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== css) throw new Error('Brand CSS drifted; run node scripts/generate-design-tokens.mjs.');
  console.log('PASS shared brand tokens and generated console CSS match');
} else {
  writeFileSync(destination, css);
  console.log(`Generated ${fileURLToPath(destination)}`);
}
