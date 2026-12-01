import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

await mkdir('deploy', { recursive: true });
await copyFile('firebase-runtime/package.json', 'deploy/package.json');
await copyFile('firebase-runtime/package-lock.json', 'deploy/package-lock.json');
await copyFile('firebase-runtime/gcloudignore', 'deploy/.gcloudignore');

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: 'deploy/index.cjs',
  external: [
    'firebase-admin',
    'firebase-admin/*',
    'firebase-functions',
    'firebase-functions/*',
  ],
});
