import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { beforeAll, afterAll, expect, test } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const capturedHash = '113aca43a6c813e6e177106f168fb229971b8dbfbf241f13a29eeea529b64d21';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error('This security characterization requires the loopback emulator');
let live; let candidate;
beforeAll(async () => {
  const source = await readFile(new URL('./fixtures/live-legacy-20261019.rules', import.meta.url), 'utf8');
  expect(hash(source)).toBe(capturedHash);
  live = await initializeTestEnvironment({ projectId: 'demo-live-legacy-audit', firestore: { rules: source } });
  candidate = await initializeTestEnvironment({ projectId: 'demo-proposed-legacy-audit', firestore: { rules: await readFile(new URL('./fixtures/proposed-server-only-legacy.rules', import.meta.url), 'utf8') } });
  for (const environment of [live, candidate]) await environment.withSecurityRulesDisabled(async (context) => {
    for (const name of ['users', 'vehicles', 'repairs', 'selfChecks']) await setDoc(doc(context.firestore(), `${name}/owner-fixture`), { firebaseUid: 'owner-fixture', userId: 'owner-fixture', synthetic: true });
    await setDoc(doc(context.firestore(), 'managedResearchExports/active'), { synthetic: true });
    await setDoc(doc(context.firestore(), 'managedResearchExports/active/private/fixture'), { synthetic: true });
    await setDoc(doc(context.firestore(), 'repairStations/station-fixture'), { synthetic: true });
    await setDoc(doc(context.firestore(), 'user_welfare_reports/owner-fixture'), { synthetic: true });
  });
});
afterAll(async () => { if (live) await live.cleanup(); if (candidate) await candidate.cleanup(); });

// Expected failures document the unresolved LIVE SEV-1, not acceptance tests.
// The first unannotated deny assertion was run RED against the captured policy.
for (const name of ['users', 'vehicles', 'repairs', 'selfChecks']) for (const operation of ['read', 'write']) {
  test.fails(`UNRESOLVED LIVE SEV1: cross-user ${name} ${operation} must be denied`, async () => {
    const db = live.authenticatedContext('reviewer-fixture', { tenantId: 'other-tenant', roles: ['beneficiary'] }).firestore();
    await assertFails(operation === 'read' ? getDoc(doc(db, `${name}/owner-fixture`)) : updateDoc(doc(db, `${name}/owner-fixture`), { syntheticChanged: true }));
  });
  test(`PROPOSED NOT DEPLOYED: server-only candidate denies cross-user ${name} ${operation}`, async () => {
    const db = candidate.authenticatedContext('reviewer-fixture').firestore();
    await assertFails(operation === 'read' ? getDoc(doc(db, `${name}/owner-fixture`)) : updateDoc(doc(db, `${name}/owner-fixture`), { syntheticChanged: true }));
  });
}
const contexts = [
  ['anonymous', null], ['unlinked', {}], ['reviewer', { scopeTest: 'reviewer', roles: ['beneficiary'] }],
  ['beneficiary', { tenantId: 'tenant-a', roles: ['beneficiary'] }], ['repairer', { tenantId: 'tenant-a', roles: ['repairer'] }],
  ['admin', { tenantId: 'tenant-a', roles: ['admin'] }], ['foreign-tenant-admin', { tenantId: 'tenant-b', roles: ['admin'] }],
];
for (const [label, claims] of contexts) test(`STAGED ONLY: captured exact LIVE source denies managed root/subcollection get/list/create/update/delete for ${label}`, async () => {
  const db = claims === null ? live.unauthenticatedContext().firestore() : live.authenticatedContext(`synthetic-${label}`, claims).firestore();
  for (const [target, parent] of [['managedResearchExports/active', 'managedResearchExports'], ['managedResearchExports/active/private/fixture', 'managedResearchExports/active/private']]) {
    await assertFails(getDoc(doc(db, target))); await assertFails(getDocs(collection(db, parent)));
    await assertFails(setDoc(doc(db, `${parent}/new-${label}`), { synthetic: true }));
    await assertFails(updateDoc(doc(db, target), { syntheticChanged: true })); await assertFails(deleteDoc(doc(db, target)));
  }
});
test('PROPOSED NOT DEPLOYED: owner direct DB also stops; compatibility approval is mandatory', async () => {
  const db = candidate.authenticatedContext('owner-fixture').firestore();
  for (const name of ['users', 'vehicles', 'repairs', 'selfChecks']) await assertFails(getDoc(doc(db, `${name}/owner-fixture`)));
  await assertSucceeds(getDoc(doc(db, 'repairStations/station-fixture')));
  await assertSucceeds(getDoc(doc(db, 'user_welfare_reports/owner-fixture')));
  await assertFails(getDoc(doc(candidate.authenticatedContext('other-fixture').firestore(), 'user_welfare_reports/owner-fixture')));
});
