import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(root, 'release/app-store-readiness.json'), 'utf8'));
const required = ['operator', 'support', 'privacy', 'deletion', 'location', 'backend', 'reviewer', 'completeness', 'archive', 'metadata'];
const errors = [];
for (const id of required) {
  const matches = manifest.requirements.filter((item) => item.id === id);
  if (matches.length !== 1) { errors.push(`${id}: required entry missing or duplicated`); continue; }
  const item = matches[0];
  const evidence = typeof item.evidence === 'string' ? item.evidence.trim() : '';
  const path = resolve(root, evidence);
  const local = relative(root, path);
  if (item.verified !== true || !evidence || local.startsWith('..') || isAbsolute(local) || !existsSync(path)) errors.push(`${item.id}: ${item.label}`);
}
if (errors.length) {
  console.error(`App Store submission BLOCKED (${errors.length})\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('Recorded release evidence is complete. Recheck the actual submitted build; this checklist does not guarantee Apple approval.');
}
