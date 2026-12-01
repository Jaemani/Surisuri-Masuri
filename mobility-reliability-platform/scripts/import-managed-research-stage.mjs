// Default is read-only. No flags activate the service or approve derived data.
import { loadManagedResearchInputs } from './managed-research-inputs.mjs';
import { runManagedResearchImport } from './managed-research-import.mjs';
import { openManagedResearchAdminGateway } from './managed-research-admin-gateway.mjs';
let gateway;
try {
  const args = process.argv.slice(2); const flags = new Map();
  for (const arg of args) {
    const [name, ...value] = arg.split('=');
    if (!['--inventory-file', '--apply-staged', '--project', '--confirm-plan', '--authorization-file'].includes(name) || flags.has(name) || name === '--apply-staged' && value.length) throw Object.assign(new Error(), { code: 'INVALID_IMPORT_ARGUMENTS' });
    flags.set(name, value.join('='));
  }
  if (!flags.get('--inventory-file')) throw Object.assign(new Error(), { code: 'ABSOLUTE_PRIVATE_INVENTORY_REQUIRED' });
  const loaded = await loadManagedResearchInputs(flags.get('--inventory-file'), { authorizationPath: flags.get('--authorization-file'), strictArtifacts: true });
  const result = await runManagedResearchImport({ ...loaded, options: { apply: flags.has('--apply-staged'), project: flags.get('--project'), confirmPlan: flags.get('--confirm-plan') },
    openGateway: async (project) => { gateway = await openManagedResearchAdminGateway(project, { credentialPath: process.env.GOOGLE_APPLICATION_CREDENTIALS, assertInputsUnchanged: loaded.assertInputsUnchanged }); return gateway; } });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  const safe = typeof error.code === 'string' && /^[A-Z][A-Z_]{2,100}$/.test(error.code) ? error.code : 'STAGED_IMPORT_FAILED';
  console.error(JSON.stringify({ status: 'blocked', code: safe, cloudWritesNotConfirmed: true, sourceFileWrites: 0, accountDeletes: 0, activationAllowed: false })); process.exitCode = 1;
} finally { if (gateway) await gateway.close(); }
