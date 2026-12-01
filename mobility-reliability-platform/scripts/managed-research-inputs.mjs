import { lstat, readFile, realpath } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageManagedResearch } from './managed-research-migration.mjs';
import { loadErasureLedger, sha256 } from './local-repair-export-erasure.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export const IMPORT_ARTIFACT_PATHS = new Set(['apps/console/src/data/existingRepairEvidence.json', 'data/private/existing-repairs/experiment.json', 'docs/evidence/EVD-20261015-001-existing-repair-experiment.json']);

export async function loadManagedResearchInputs(inventoryPath, { authorizationPath, strictArtifacts = false } = {}) {
  const baselines = new Map(); const privateBase = resolve(root, 'artifacts/private');
  async function confined(path, base, privateFile = true, track = true) {
    const info = await lstat(path); const actual = await realpath(path); const parent = await realpath(base); const rel = relative(parent, actual);
    if (!info.isFile() || info.isSymbolicLink() || rel.startsWith('..') || isAbsolute(rel) || privateFile && (info.mode & 0o077) !== 0 || info.size > 800_000) fail('UNSAFE_MIGRATION_INPUT');
    const bytes = await readFile(actual); if (track) baselines.set(path, { base, privateFile, hash: sha256(bytes) }); return bytes;
  }
  if (!isAbsolute(inventoryPath)) fail('ABSOLUTE_PRIVATE_INVENTORY_REQUIRED');
  const inventory = JSON.parse(await confined(inventoryPath, privateBase));
  const directory = resolve(root, 'data/private/existing-repairs');
  if (await realpath(directory) !== resolve(await realpath(root), 'data/private/existing-repairs')) fail('UNSAFE_EXPORT_DIRECTORY');
  const datasetBytes = await confined(resolve(directory, 'dataset.json'), directory);
  const manifest = JSON.parse(await confined(resolve(directory, 'manifest.json'), directory));
  const key = await confined(resolve(directory, 'pseudonym.key'), directory);
  const ledger = await loadErasureLedger(directory);
  const ledgerPath = resolve(directory, 'erasure-exclusions.json');
  try { await confined(ledgerPath, directory); } catch (error) { if (error.code !== 'ENOENT') throw error; baselines.set(ledgerPath, { absent: true }); }
  const baselineProof = inventory.keyBaselineEvidencePath === undefined ? undefined : JSON.parse(await confined(resolve(root, inventory.keyBaselineEvidencePath), privateBase));
  const authorization = authorizationPath === undefined ? undefined : JSON.parse(await confined(authorizationPath, privateBase));
  const artifacts = [];
  for (const artifact of inventory.artifacts ?? []) {
    if (!artifact.path?.endsWith('.json') || isAbsolute(artifact.path) || strictArtifacts && !IMPORT_ARTIFACT_PATHS.has(artifact.path)) fail('REVIEWED_REPOSITORY_ARTIFACT_REQUIRED');
    const bytes = await confined(resolve(root, artifact.path), root, false);
    if (strictArtifacts) {
      const body = JSON.parse(bytes); const lineage = body.datasetSha256 ?? body.data?.datasetSha256;
      if (lineage !== manifest.datasetSha256 || artifact.sourceDatasetSha256 !== lineage) fail('ARTIFACT_SOURCE_LINEAGE_MISMATCH');
    }
    artifacts.push({ id: artifact.id, bytes });
  }
  const staged = stageManagedResearch({ datasetBytes, manifest, key, ledger, inventory, artifacts, baselineProof });
  async function assertInputsUnchanged() {
    for (const [path, baseline] of baselines) {
      if (baseline.absent) { try { await lstat(path); } catch (error) { if (error.code === 'ENOENT') continue; throw error; } fail('LOCAL_INPUT_CHANGED'); }
      if (sha256(await confined(path, baseline.base, baseline.privateFile, false)) !== baseline.hash) fail('LOCAL_INPUT_CHANGED');
    }
  }
  return { staged, authorization, assertInputsUnchanged };
}
