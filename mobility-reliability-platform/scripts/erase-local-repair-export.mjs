#!/usr/bin/env node
// Default: private request + dataset inspection only, no writes/locks/cloud calls.
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { realpath } from 'node:fs/promises';
import { readPrivateFile, prepareLocalExportErasure, applyLocalExportErasure } from './local-repair-export-erasure.mjs';
const repo = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
try {
  const file = args.find((value) => value.startsWith('--request-file='))?.slice('--request-file='.length);
  const confirm = args.find((value) => value.startsWith('--confirm-plan='))?.slice('--confirm-plan='.length);
  if (!file || args.some((value) => value !== '--apply' && !value.startsWith('--request-file=') && !value.startsWith('--confirm-plan='))) throw Object.assign(new Error(), { code: 'PRIVATE_REQUEST_FILE_REQUIRED' });
  const requestPath = resolve(file);
  const privateRoot = await realpath(join(repo, 'artifacts/private'));
  if (!requestPath.startsWith(`${join(repo, 'artifacts/private')}/`) || !(await realpath(requestPath)).startsWith(`${privateRoot}/`)) throw Object.assign(new Error(), { code: 'REQUEST_MUST_BE_IN_PRIVATE_ARTIFACTS' });
  const request = JSON.parse(await readPrivateFile(requestPath));
  const directory = join(repo, 'data/private/existing-repairs');
  if ((await realpath(directory)) !== join(await realpath(repo), 'data/private/existing-repairs')) throw Object.assign(new Error(), { code: 'UNSAFE_EXPORT_DIRECTORY' });
  if (args.includes('--apply')) {
    const receipt = await applyLocalExportErasure(directory, request, confirm);
    console.log(JSON.stringify({ mode: 'local-apply', removedRows: receipt.removedRows, localDatasetErasureComplete: true, globalErasureComplete: false, derivedArtifactErasureVerified: false }));
  } else {
    const plan = await prepareLocalExportErasure(directory, request);
    console.log(JSON.stringify({ mode: 'dry-run', beforeRows: plan.summary.beforeRows, afterRows: plan.summary.afterRows, removedRows: plan.summary.removedRows, planDigest: plan.planDigest, writes: 0, identityOwnershipVerifiedByTool: false, globalErasureComplete: false }));
  }
} catch (error) {
  const code = error?.code;
  console.error(JSON.stringify({ failed: true, code: typeof code === 'string' && /^[A-Z0-9_/-]+$/.test(code) ? code : 'LOCAL_EXPORT_ERASURE_FAILED', privateIdentifiersPrinted: false }));
  process.exitCode = 1;
}
