import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { FirestoreProductProjectionStore } from '../../../services/domain-command/src/projection-store.ts';
import { getConsoleOperationsSnapshotHandler } from '../../../services/domain-command/src/projection-http.ts';
const require = createRequire(new URL('../../../services/domain-command/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app'); const { getFirestore } = require('firebase-admin/firestore');
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error('Loopback emulator only');
const tid = 'tenant-a'; let environment; let app; let admin;
const validMember = (uid, patch = {}) => ({ tenant_id: tid, firebase_uid: uid, roles: ['case_worker'], status: 'active', valid_from: Timestamp.fromMillis(Date.now() - 60_000), ...patch });
async function seed(path, data) { await environment.withSecurityRulesDisabled(async (context) => setDoc(doc(context.firestore(), path), data)); }
beforeAll(async () => {
  const rules = await readFile(new URL('../../../release/firestore.server-projections-only.rules', import.meta.url), 'utf8');
  environment = await initializeTestEnvironment({ projectId: 'demo-final-server-projections', firestore: { rules } });
  app = initializeApp({ projectId: 'demo-final-server-projections' }); admin = getFirestore(app);
  await seed(`tenants/${tid}`, { tenant_id: tid, status: 'active', display_name: '기관 fixture' });
  await seed('tenants/tenant-b', { tenant_id: 'tenant-b', status: 'active' });
  await seed(`tenants/${tid}/memberships/staff`, validMember('staff'));
  await seed(`tenants/${tid}/memberships/admin`, validMember('admin', { roles: ['tenant_admin'] }));
  await seed(`tenants/${tid}/memberships/beneficiary`, validMember('beneficiary', { roles: ['beneficiary'] }));
  await seed(`tenants/${tid}/memberships/repairer`, validMember('repairer', { roles: ['repairer'] }));
  await seed(`tenants/${tid}/memberships/cancelled`, validMember('cancelled')); await seed('accountDeletionRequests/cancelled', { state: 'cancelled' });
  await seed(`tenants/${tid}/people/person-fixture`, { tenant_id: tid, person_id: 'person-fixture', public_code: 'P-FIXTURE', status: 'active' });
  for (const path of ['users/owner', 'vehicles/owner', 'repairs/owner', 'selfChecks/owner', 'repairStations/station', 'user_welfare_reports/beneficiary', `tenants/${tid}/privatePeople/person-fixture`, `tenants/${tid}/repairs/repair-fixture`, 'managedResearchExports/active', 'managedResearchExports/active/private/fixture']) await seed(path, { synthetic: true });
});
afterAll(async () => { if (environment) await environment.cleanup(); if (app) await deleteApp(app); });

test('production CLI deploy source is the reviewed minimal policy, never the historical canonical-client policy', async () => {
  const config = JSON.parse(await readFile(new URL('../../../firebase.json', import.meta.url)));
  expect(config.firestore.rules).toBe('firestore.rules');
  expect(await readFile(new URL('../../../firestore.rules', import.meta.url), 'utf8')).toBe(await readFile(new URL('../../../release/firestore.server-projections-only.rules', import.meta.url), 'utf8'));
});
test('only own valid staff tenant and own membership get support console discovery; no lists or writes', async () => {
  for (const uid of ['staff', 'admin', 'cancelled']) {
    const db = environment.authenticatedContext(uid).firestore();
    await assertSucceeds(getDoc(doc(db, `tenants/${tid}`))); await assertSucceeds(getDoc(doc(db, `tenants/${tid}/memberships/${uid}`)));
    await assertFails(getDocs(collection(db, 'tenants'))); await assertFails(getDocs(collection(db, `tenants/${tid}/memberships`)));
    await assertFails(getDoc(doc(db, `tenants/${tid}/memberships/beneficiary`))); await assertFails(getDoc(doc(db, 'tenants/tenant-b')));
    await assertFails(setDoc(doc(db, `tenants/${tid}/memberships/${uid}`), validMember(uid)));
  }
});
for (const [label, patch] of [
  ['revoked', { status: 'revoked' }], ['expired', { valid_to: Timestamp.fromMillis(1) }], ['future', { valid_from: Timestamp.fromMillis(4_102_444_800_000) }],
  ['malformed-from', { valid_from: 'not-timestamp' }], ['malformed-to', { valid_to: 'not-timestamp' }], ['wrong-uid', { firebase_uid: 'someone-else' }],
  ['wrong-tenant', { tenant_id: 'tenant-b' }], ['unknown-role', { roles: ['tenant_admin', 'superuser'] }], ['empty-roles', { roles: [] }],
]) test(`production bootstrap denies ${label} membership`, async () => {
  await seed(`tenants/${tid}/memberships/${label}`, validMember(label, patch)); const db = environment.authenticatedContext(label).firestore();
  await assertFails(getDoc(doc(db, `tenants/${tid}`))); await assertFails(getDoc(doc(db, `tenants/${tid}/memberships/${label}`)));
});
for (const state of ['pending', 'processing', 'failed', 'completed']) test(`withdrawal ${state} stops staff bootstrap as well as raw welfare reads`, async () => {
  const uid = `withdrawal-${state}`; await seed(`tenants/${tid}/memberships/${uid}`, validMember(uid)); await seed(`accountDeletionRequests/${uid}`, { state });
  const db = environment.authenticatedContext(uid).firestore(); await assertFails(getDoc(doc(db, `tenants/${tid}`))); await assertFails(getDoc(doc(db, `tenants/${tid}/memberships/${uid}`)));
  await assertFails(getDoc(doc(db, `user_welfare_reports/${uid}`)));
});
for (const uid of [null, 'unlinked', 'beneficiary', 'repairer', 'staff', 'admin']) test(`no business/private/legacy client data access or writes for ${uid ?? 'anonymous'}`, async () => {
  const db = uid === null ? environment.unauthenticatedContext().firestore() : environment.authenticatedContext(uid).firestore();
  const paths = ['users/owner', 'vehicles/owner', 'repairs/owner', 'selfChecks/owner', 'repairStations/station', 'user_welfare_reports/beneficiary', `tenants/${tid}/people/person-fixture`, `tenants/${tid}/privatePeople/person-fixture`, `tenants/${tid}/repairs/repair-fixture`, 'managedResearchExports/active', 'managedResearchExports/active/private/fixture'];
  for (const path of paths) {
    const parent = path.split('/').slice(0, -1).join('/');
    await assertFails(getDoc(doc(db, path))); await assertFails(getDocs(collection(db, parent)));
    await assertFails(setDoc(doc(db, `${parent}/new-${uid ?? 'anonymous'}`), { synthetic: true }));
    await assertFails(updateDoc(doc(db, path), { changed: true })); await assertFails(deleteDoc(doc(db, path)));
  }
});
test('server HTTP projection still reads via Admin SDK while direct client access remains denied', async () => {
  const store = new FirestoreProductProjectionStore(admin); const result = { headers: {} };
  const response = { status(code) { result.code = code; return response; }, json(body) { result.body = body; return body; }, set(name, value) { result.headers[name] = value; return response; } };
  await getConsoleOperationsSnapshotHandler({ method: 'GET', headers: { authorization: 'Bearer synthetic-verifier-token', 'x-firebase-appcheck': 'synthetic-appcheck', 'x-tenant-id': tid }, query: { projection: 'users' } }, response, { store, resolveActor: async (_id, _app, tenant) => { expect(tenant).toBe(tid); return { uid: 'staff', tenantId: tid, roles: ['case_worker'] }; } });
  expect(result.code).toBe(200); expect(result.headers['X-Tenant-Id']).toBe(tid); expect(result.headers['Cache-Control']).toContain('no-store');
  expect(result.body).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'P-FIXTURE' })]));
  expect((await admin.doc(`tenants/${tid}/people/person-fixture`).get()).exists).toBe(true);
});
