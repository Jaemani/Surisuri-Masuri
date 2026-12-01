// Local export erasure is NOT proof of cloud/account/global-copy erasure.
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { lstat, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const HEX = /^[a-f0-9]{64}$/;
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function managedInventoryVersion(tenantId, inventory) {
  const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value;
  return sha256(JSON.stringify([tenantId, canonical(inventory)]));
}
const unique = (values) => [...new Set(values)].sort();
const emptyLedger = () => ({ schemaVersion: 'local-repair-erasure-exclusions.v1', deviceGroups: [], eventKeys: [], requestDigests: [] });
function validateLedger(value) {
  if (value?.schemaVersion !== 'local-repair-erasure-exclusions.v1' ||
      ['deviceGroups', 'eventKeys', 'requestDigests'].some((key) => !Array.isArray(value[key]) || value[key].some((id) => typeof id !== 'string' || !HEX.test(id))) ||
      Object.keys(value).some((key) => !['schemaVersion', 'deviceGroups', 'eventKeys', 'requestDigests'].includes(key))) fail('INVALID_ERASURE_LEDGER');
  return { schemaVersion: value.schemaVersion, deviceGroups: unique(value.deviceGroups), eventKeys: unique(value.eventKeys), requestDigests: unique(value.requestDigests) };
}
export const ledgerSha256 = (ledger) => sha256(JSON.stringify(validateLedger(ledger)));
export async function readPrivateFile(path) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o077) !== 0) fail('PRIVATE_REGULAR_FILE_REQUIRED');
  return readFile(path);
}
export async function loadErasureLedger(directory) {
  try { return validateLedger(JSON.parse(await readPrivateFile(join(directory, 'erasure-exclusions.json')))); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // A previously committed erasure ledger must never silently disappear.
    try {
      const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
      if (manifest.erasureLedgerSha256 && manifest.erasureLedgerSha256 !== ledgerSha256(emptyLedger())) fail('ERASURE_LEDGER_MISSING');
    } catch (manifestError) { if (manifestError.code !== 'ENOENT') throw manifestError; }
    return emptyLedger();
  }
}
export function excludedByErasure(row, ledger) {
  return ledger.deviceGroups.includes(row.deviceGroup) || ledger.eventKeys.includes(row.eventKey);
}
export async function withExportMutationLock(directory, action) {
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) fail('UNSAFE_EXPORT_DIRECTORY');
  const path = join(directory, '.mutation.lock');
  let file;
  try { file = await open(path, 'wx', 0o600); } catch (error) { if (error.code === 'EEXIST') fail('LOCAL_EXPORT_LOCKED'); throw error; }
  try { await file.writeFile(JSON.stringify({ pid: process.pid, operation: 'export-or-erasure' })); return await action(); }
  finally { await file.close(); await unlink(path); }
}
function validateRequest(request) {
  if (request?.schemaVersion !== 'local-repair-erasure-request.v1' || !HEX.test(request.requestDigest ?? '') ||
      !Number.isSafeInteger(request.generation) || request.generation < 1 || request.identityInventoryComplete !== true ||
      !Array.isArray(request.legacyDeviceIds) || !Array.isArray(request.legacyRepairIds) ||
      [...request.legacyDeviceIds, ...request.legacyRepairIds].some((id) => typeof id !== 'string' || id.length < 1 || id.length > 200 || /[\u0000-\u001f/]/.test(id)) ||
      request.legacyDeviceIds.length + request.legacyRepairIds.length === 0 && request.expectedNoLegacySubject !== true) fail('VERIFIED_SUBJECT_REQUEST_REQUIRED');
}
export function planLocalExportErasure({ datasetBytes, manifest, key, ledger, request }) {
  validateRequest(request);
  if (!Buffer.isBuffer(key) || key.length !== 32) fail('INVALID_PSEUDONYM_KEY');
  const dataset = JSON.parse(datasetBytes.toString('utf8'));
  if (dataset.schemaVersion !== 'existing-repairs.offline.v1' || !Array.isArray(dataset.rows) || dataset.rows.some((row) => !HEX.test(row.eventKey ?? '') || !HEX.test(row.deviceGroup ?? ''))) fail('UNSUPPORTED_EXPORT_DATASET');
  if (manifest.datasetSha256 !== sha256(datasetBytes)) fail('EXPORT_MANIFEST_HASH_MISMATCH');
  if (manifest.pseudonymKeySha256 && manifest.pseudonymKeySha256 !== sha256(key)) fail('PSEUDONYM_KEY_BASELINE_MISMATCH');
  const beforeLedger = validateLedger(ledger);
  if (manifest.erasureLedgerSha256 && manifest.erasureLedgerSha256 !== ledgerSha256(beforeLedger) && !beforeLedger.requestDigests.includes(request.requestDigest)) fail('EXPORT_LEDGER_HASH_MISMATCH');
  const token = (kind, id) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
  const afterLedger = validateLedger({ ...beforeLedger,
    deviceGroups: [...beforeLedger.deviceGroups, ...request.legacyDeviceIds.map((id) => token('device', id))],
    eventKeys: [...beforeLedger.eventKeys, ...request.legacyRepairIds.map((id) => token('repair', id))],
    requestDigests: [...beforeLedger.requestDigests, request.requestDigest],
  });
  const rows = dataset.rows.filter((row) => !excludedByErasure(row, afterLedger));
  const afterBytes = Buffer.from(JSON.stringify({ ...dataset, rows }));
  const componentCounts = {};
  for (const row of rows) for (const component of row.components ?? []) componentCounts[component] = (componentCounts[component] ?? 0) + 1;
  const afterManifest = { ...manifest, eligible: rows.length, accidentTrue: rows.filter((row) => row.accident).length,
    deviceGroups: new Set(rows.map((row) => row.deviceGroup)).size, componentCounts,
    occurredAtMin: rows[0]?.occurredAt ?? null, occurredAtMax: rows.at(-1)?.occurredAt ?? null,
    datasetSha256: sha256(afterBytes), erasureLedgerSha256: ledgerSha256(afterLedger),
    derivedArtifactsRequireRegeneration: true,
  };
  const summary = { schemaVersion: 'local-repair-erasure-plan.v1', requestDigest: request.requestDigest, generation: request.generation,
    beforeDatasetSha256: sha256(datasetBytes), afterDatasetSha256: sha256(afterBytes),
    beforeLedgerSha256: ledgerSha256(beforeLedger), afterLedgerSha256: ledgerSha256(afterLedger),
    beforeRows: dataset.rows.length, afterRows: rows.length, removedRows: dataset.rows.length - rows.length,
    pseudonymKeyBaselineVerified: manifest.pseudonymKeySha256 === sha256(key) };
  return { summary, planDigest: sha256(JSON.stringify(summary)), afterBytes, afterManifest, afterLedger };
}
async function atomicPrivateWrite(path, bytes) {
  // No backup copy of the old personal dataset is created.
  const temporary = `${path}.${randomUUID()}.tmp`;
  const file = await open(temporary, 'wx', 0o600);
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  try { await rename(temporary, path); } catch (error) { await unlink(temporary); throw error; }
}
export async function prepareLocalExportErasure(directory, request) {
  const [datasetBytes, manifestBytes, key, ledger] = await Promise.all([
    readPrivateFile(join(directory, 'dataset.json')), readPrivateFile(join(directory, 'manifest.json')),
    readPrivateFile(join(directory, 'pseudonym.key')), loadErasureLedger(directory),
  ]);
  return planLocalExportErasure({ datasetBytes, manifest: JSON.parse(manifestBytes), key, ledger, request });
}
export async function applyLocalExportErasure(directory, request, expectedPlanDigest) {
  if (!HEX.test(expectedPlanDigest ?? '')) fail('EXPLICIT_PLAN_DIGEST_REQUIRED');
  return withExportMutationLock(directory, async () => {
    const plan = await prepareLocalExportErasure(directory, request);
    if (plan.planDigest !== expectedPlanDigest) fail('LOCAL_ERASURE_PLAN_CHANGED');
    let previousInvalidations = [];
    try {
      const previous = JSON.parse(await readPrivateFile(join(directory, 'artifact-invalidation.json')));
      if (previous.schemaVersion !== 'local-repair-artifact-invalidation.v1' || !Array.isArray(previous.invalidatedDatasetSha256s) || previous.invalidatedDatasetSha256s.some((hash) => !HEX.test(hash))) fail('INVALID_ARTIFACT_INVALIDATION_RECORD');
      previousInvalidations = previous.invalidatedDatasetSha256s;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    // Block new exports before the first destructive write. Failed runs leave no
    // completion receipt, so callers must retry/reconcile and must not mark done.
    await atomicPrivateWrite(join(directory, 'erasure-exclusions.json'), JSON.stringify(plan.afterLedger));
    const invalidation = { schemaVersion: 'local-repair-artifact-invalidation.v1', sourceDatasetSha256: plan.summary.beforeDatasetSha256,
      replacementDatasetSha256: plan.summary.afterDatasetSha256, planDigest: plan.planDigest,
      invalidatedDatasetSha256s: unique([...previousInvalidations, ...(plan.summary.beforeDatasetSha256 !== plan.summary.afterDatasetSha256 ? [plan.summary.beforeDatasetSha256] : [])]),
      status: 'REGENERATION_REQUIRED', scope: 'All features, fitted models, reports, bundled console evidence and copies derived from the old dataset. Not proof that external copies were deleted.' };
    await atomicPrivateWrite(join(directory, 'artifact-invalidation.json'), JSON.stringify(invalidation));
    await atomicPrivateWrite(join(directory, 'dataset.json'), plan.afterBytes);
    await atomicPrivateWrite(join(directory, 'manifest.json'), JSON.stringify(plan.afterManifest));
    // Receipt deliberately does not claim external artifact/account erasure.
    const receipt = { ...plan.summary, planDigest: plan.planDigest, localDatasetErasureComplete: true,
      globalErasureComplete: false, derivedArtifactErasureVerified: false, recordedAt: new Date().toISOString() };
    await atomicPrivateWrite(join(directory, `erasure-receipt-${request.requestDigest}-${request.generation}.json`), JSON.stringify(receipt));
    return receipt;
  });
}
