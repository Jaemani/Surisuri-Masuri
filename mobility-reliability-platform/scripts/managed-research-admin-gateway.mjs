import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { MANAGED_PROJECT, MANAGED_TARGET, MANAGED_TENANT } from './managed-research-import.mjs';
const require = createRequire(new URL('../services/domain-command/package.json', import.meta.url));
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export async function openManagedResearchAdminGateway(projectId, { credentialPath, assertInputsUnchanged }) {
  if (projectId !== MANAGED_PROJECT || !credentialPath || process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) fail('EXPLICIT_LIVE_PROJECT_CREDENTIAL_REQUIRED');
  const serviceAccount = JSON.parse(await readFile(credentialPath, 'utf8'));
  if (serviceAccount.project_id !== MANAGED_PROJECT || serviceAccount.type !== 'service_account') fail('STAGED_IMPORT_PROJECT_MISMATCH');
  const { initializeApp, cert, deleteApp } = require('firebase-admin/app'); const { getFirestore } = require('firebase-admin/firestore');
  const credential = cert(serviceAccount); const app = initializeApp({ projectId, credential }, `managed-stage-${Date.now()}`); const db = getFirestore(app);
  async function getRules(resource) {
    const token = await credential.getAccessToken();
    const response = await fetch(`https://firebaserules.googleapis.com/v1/${resource}`, { headers: { authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) fail('LIVE_RULES_READ_PERMISSION_REQUIRED'); return response.json();
  }
  return { projectId, close: () => deleteApp(app), assertLocalInputsUnchanged: assertInputsUnchanged,
    async readLiveRules() {
      const release = await getRules(`projects/${MANAGED_PROJECT}/releases/cloud.firestore`);
      if (!/^projects\/soo-ri\/rulesets\/[^/]+$/.test(release.rulesetName ?? '')) fail('LIVE_RULES_BOUNDARY_MISMATCH');
      const ruleset = await getRules(release.rulesetName);
      if (ruleset.source?.files?.length !== 1 || typeof ruleset.source.files[0].content !== 'string') fail('LIVE_RULES_BOUNDARY_MISMATCH');
      return { releaseName: release.name, rulesetName: release.rulesetName, source: ruleset.source.files[0].content };
    },
    async readSourceBindings() {
      const tenant = db.doc(`tenants/${MANAGED_TENANT}`);
      const [repairs, aliases, devices] = await Promise.all([db.collection('repairs').select('vehicleId').get(), tenant.collection('externalIdentifiers').select('source_collection', 'source_id', 'target_id').get(), tenant.collection('devices').select().get()]);
      return { repairs: repairs.docs.map((doc) => ({ id: doc.id, vehicleId: doc.get('vehicleId') })), deviceAliases: aliases.docs.map((doc) => doc.data()), canonicalDeviceIds: devices.docs.map((doc) => doc.id) };
    },
    async targetExists() { return (await db.doc(MANAGED_TARGET).get()).exists; },
    async createOnly(target, state) {
      if (target !== MANAGED_TARGET || state.status !== 'staged' || state.tenant_id !== MANAGED_TENANT || state.inventory?.unmanaged_copies_cleared !== false || state.inventory?.consumer_inventory_complete !== false) fail('STAGED_IMPORT_NOT_STAGED');
      await db.doc(MANAGED_TARGET).create(state); // Atomic absent precondition, never set/update/delete.
    },
  };
}
