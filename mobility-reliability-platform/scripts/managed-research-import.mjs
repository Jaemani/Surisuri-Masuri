// A narrow, privileged staging boundary, not an activation or erasure command.
import { createHmac } from 'node:crypto';
import { sha256, managedInventoryVersion } from './local-repair-export-erasure.mjs';
export const MANAGED_TARGET = 'managedResearchExports/active';
export const MANAGED_PROJECT = 'soo-ri';
export const MANAGED_TENANT = '01a03b5d-d400-76ea-a478-7c676b7ca817';
// Pin the exact source covered by the Rules emulator deny matrix. A new Rules
// version requires re-running the matrix and reviewing this pin, not a CLI override.
export const TESTED_RULES_SHA256 = 'bc47353f8e98668cecdfa5d88d70a5a545bc93e40386ddcabceca8b6595cb484';
// EVD-20261019-013 proves ONLY managed-root denial for this exact historical
// source. Legacy cross-user access remains a SEV-1; this pin cannot authorize READY.
export const STAGED_ONLY_HISTORICAL_RULES_SHA256 = '113aca43a6c813e6e177106f168fb229971b8dbfbf241f13a29eeea529b64d21';
export const PRODUCTION_SERVER_PROJECTIONS_RULES_SHA256 = 'e4d25924e8cb844af45a670b921744703a4bbc74b835ef96afb0408b086c5eda';
const stagedRulesPins = new Set([PRODUCTION_SERVER_PROJECTIONS_RULES_SHA256, TESTED_RULES_SHA256, STAGED_ONLY_HISTORICAL_RULES_SHA256]);
const deny = (code) => { throw Object.assign(new Error(code), { code }); };
export async function runManagedResearchImport({ staged, options = {}, authorization, openGateway, now = Date.now }) {
  if (options.apply !== true) return { ...staged.summary, sourceFileWrites: 0, accountDeletes: 0, fullReleaseAuthorized: false, legacyClientIncidentResolved: false };
  const digest = sha256(JSON.stringify(staged.state));
  if (options.project !== MANAGED_PROJECT || options.confirmPlan !== digest || staged.summary.planDigest !== digest) deny('STAGED_IMPORT_PLAN_UNAPPROVED');
  const approved = Date.parse(authorization?.approvedAt ?? ''); const expiry = Date.parse(authorization?.expiresAt ?? '');
  if (authorization?.schemaVersion !== 'managed-research-staged-authorization.v1' || authorization.projectId !== MANAGED_PROJECT || authorization.tenantId !== MANAGED_TENANT ||
      authorization.target !== MANAGED_TARGET || authorization.planDigest !== digest || authorization.purpose !== 'withdrawal-managed-staging-only' ||
      typeof authorization.approvedBy !== 'string' || !authorization.approvedBy.trim() || !Number.isFinite(approved) || !Number.isFinite(expiry) || approved > now() || expiry <= now() || expiry - approved > 24 * 60 * 60 * 1000 ||
      authorization.dateAndPartsRemainUnverified !== true || authorization.noActivationOrOperationalRecommendation !== true) deny('STAGED_IMPORT_AUTHORIZATION_REQUIRED');
  if (staged.state.tenant_id !== MANAGED_TENANT || staged.state.status !== 'staged' || staged.state.inventory?.unmanaged_copies_cleared !== false || staged.state.inventory?.consumer_inventory_complete !== false ||
      staged.state.inventory_version !== managedInventoryVersion(MANAGED_TENANT, staged.state.inventory)) deny('STAGED_IMPORT_NOT_STAGED');
  const gateway = await openGateway(options.project);
  if (gateway.projectId !== MANAGED_PROJECT) deny('STAGED_IMPORT_PROJECT_MISMATCH');
  const rules = await gateway.readLiveRules();
  const liveRulesHash = sha256(rules.source ?? '');
  if (rules.releaseName !== 'projects/soo-ri/releases/cloud.firestore' || !/^projects\/soo-ri\/rulesets\/[^/]+$/.test(rules.rulesetName ?? '') ||
      !stagedRulesPins.has(liveRulesHash)) deny('LIVE_RULES_BOUNDARY_MISMATCH');
  const key = Buffer.from(staged.state.pseudonym_key_base64 ?? '', 'base64');
  if (key.length !== 32 || key.toString('base64') !== staged.state.pseudonym_key_base64 || sha256(key) !== staged.state.manifest?.pseudonymKeySha256 ||
      sha256(key) !== staged.state.inventory.pseudonym_key_sha256 || sha256(staged.state.dataset_json ?? '') !== staged.state.manifest?.datasetSha256) deny('CURRENT_KEY_DATASET_BASELINE_MISMATCH');
  let dataset; try { dataset = JSON.parse(staged.state.dataset_json); } catch { deny('CURRENT_SOURCE_BINDING_MISMATCH'); }
  if (dataset?.schemaVersion !== 'existing-repairs.offline.v1' || !Array.isArray(dataset.rows) || !dataset.rows.length || new Set(dataset.rows.map((row) => row.eventKey)).size !== dataset.rows.length) deny('CURRENT_SOURCE_BINDING_MISMATCH');
  const token = (kind, id) => createHmac('sha256', key).update(`${kind}:${id}`).digest('hex');
  const binding = await gateway.readSourceBindings();
  const repairs = new Map(binding.repairs.map((repair) => [token('repair', repair.id), repair.vehicleId]));
  const deviceIds = new Set(binding.canonicalDeviceIds); const aliases = new Map();
  for (const alias of binding.deviceAliases) {
    if (alias.source_collection !== 'vehicles' || !deviceIds.has(alias.target_id) || typeof alias.source_id !== 'string') continue;
    const group = token('device', alias.source_id); const targets = aliases.get(group) ?? new Set(); targets.add(alias.target_id); aliases.set(group, targets);
  }
  for (const row of dataset.rows) {
    const device = repairs.get(row.eventKey);
    if (typeof device !== 'string' || token('device', device) !== row.deviceGroup || aliases.get(row.deviceGroup)?.size !== 1) deny('CURRENT_SOURCE_BINDING_MISMATCH');
  }
  if (await gateway.targetExists()) deny('MANAGED_TARGET_ALREADY_EXISTS');
  const currentRules = await gateway.readLiveRules();
  if (currentRules.rulesetName !== rules.rulesetName || currentRules.releaseName !== rules.releaseName || sha256(currentRules.source ?? '') !== liveRulesHash) deny('LIVE_RULES_BOUNDARY_CHANGED');
  if (typeof gateway.assertLocalInputsUnchanged !== 'function') deny('LOCAL_INPUT_BASELINE_REQUIRED');
  await gateway.assertLocalInputsUnchanged();
  if (expiry <= now()) deny('STAGED_IMPORT_AUTHORIZATION_REQUIRED');
  try { await gateway.createOnly(MANAGED_TARGET, staged.state); }
  catch (error) { deny(Number(error?.code) === 6 || error?.code === 'already-exists' ? 'MANAGED_TARGET_ALREADY_EXISTS' : 'STAGED_CREATE_FAILED'); }
  return { mode: 'created-staged', projectId: MANAGED_PROJECT, target: MANAGED_TARGET, planDigest: digest,
    rowCount: dataset.rows.length, deviceGroups: new Set(dataset.rows.map((row) => row.deviceGroup)).size,
    liveRulesSha256: liveRulesHash, liveRuleset: rules.rulesetName, verifiedAt: new Date(now()).toISOString(),
    rulesAdmissionScope: liveRulesHash === STAGED_ONLY_HISTORICAL_RULES_SHA256 ? 'STAGED_ONLY_HISTORICAL_DENY_MATRIX' : 'STAGED_ONLY_TESTED_RULES',
    fullReleaseAuthorized: false, legacyClientIncidentResolved: false,
    status: 'staged', cloudWrites: 1, sourceFileWrites: 0, accountDeletes: 0, activationAllowed: false };
}
