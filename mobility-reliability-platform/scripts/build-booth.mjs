import './retired-booth-guard.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

// Public bundles must not inherit a developer's production public environment.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(EXPO_PUBLIC_|VITE_|GOOGLE_APPLICATION_CREDENTIALS$)/.test(key)));
env.EXPO_NO_DOTENV = '1';
const run = (args, cwd = process.cwd()) => execFileSync('rtk', ['proxy', ...args], { cwd, env, stdio: 'inherit' });
run(['pnpm', 'exec', 'expo', 'export', '--platform', 'web', '--output-dir', 'dist/booth'], resolve('apps/mobile'));
run(['pnpm', 'exec', 'vite', 'build', '--config', 'vite.booth.config.ts'], resolve('apps/console'));
run(['node', 'scripts/booth-package.mjs']);
let count = 0;
for (const root of ['apps/mobile/dist/booth', 'apps/console/dist/booth']) {
  for (const file of readdirSync(root, { recursive: true })) {
    const path = resolve(root, file);
    if (!statSync(path).isFile()) continue;
    count++;
    if (/\.(pem|key|map)$|service.account|GoogleService-Info|google-services/.test(file)) throw new Error(`Unexpected file: ${file}`);
    if (/\.(js|json|html)$/.test(file) && /-----BEGIN (?:RSA )?PRIVATE KEY-----|firebase-adminsdk-fbsvc@|soo-ri\.firebaseapp\.com|soo-ri\.cloudfunctions\.net/.test(readFileSync(path, 'utf8'))) throw new Error(`Production configuration in: ${file}`);
  }
}
console.log(`Verified ${count} booth export files; no private-key or production Firebase endpoint patterns found.`);
