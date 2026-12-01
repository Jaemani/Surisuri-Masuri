// Read-only plan. Never writes a managed document, credentials or old export.
import { lstat, readFile, realpath } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageManagedResearch } from './managed-research-migration.mjs';
import { loadErasureLedger } from './local-repair-export-erasure.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
async function confined(path, base, privateFile = true) {
  const info = await lstat(path); const actual = await realpath(path); const parent = await realpath(base); const rel = relative(parent, actual);
  if (!info.isFile() || info.isSymbolicLink() || rel.startsWith('..') || isAbsolute(rel) || privateFile && (info.mode & 0o077) !== 0 || info.size > 800_000) fail('UNSAFE_MIGRATION_INPUT');
  return readFile(actual);
}
try {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !args[0].startsWith('--inventory-file=')) fail('USAGE_inventory_file_absolute_private_path');
  const path = args[0].slice('--inventory-file='.length); if (!isAbsolute(path)) fail('ABSOLUTE_PRIVATE_INVENTORY_REQUIRED');
  const inventory = JSON.parse(await confined(path, resolve(root, 'artifacts/private')));
  const directory = resolve(root, 'data/private/existing-repairs');
  const datasetBytes = await confined(resolve(directory, 'dataset.json'), directory);
  const manifest = JSON.parse(await confined(resolve(directory, 'manifest.json'), directory));
  const key = await confined(resolve(directory, 'pseudonym.key'), directory);
  const ledger = await loadErasureLedger(directory);
  const baselineProof = inventory.keyBaselineEvidencePath === undefined ? undefined : JSON.parse(await confined(resolve(root, inventory.keyBaselineEvidencePath), resolve(root, 'artifacts/private')));
  const artifacts = [];
  for (const artifact of inventory.artifacts ?? []) {
    if (!artifact.path?.endsWith('.json') || isAbsolute(artifact.path)) fail('REPOSITORY_JSON_ARTIFACT_REQUIRED');
    artifacts.push({ id: artifact.id, bytes: await confined(resolve(root, artifact.path), root, false) });
  }
  console.log(JSON.stringify(stageManagedResearch({ datasetBytes, manifest, key, ledger, inventory, artifacts, baselineProof }).summary, null, 2));
} catch (error) { console.error(JSON.stringify({ status: 'blocked', code: error.code ?? 'MIGRATION_INPUT_INVALID', cloudWrites: false, localDeletes: false })); process.exitCode = 1; }
