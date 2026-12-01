// Read-only, coordinate/contact/free-text-free export. Never imports legacy runtime code.
import { createRequire } from 'node:module';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isReviewIdentity, excludedReviewRecord } from './review_exclusion.mjs';
import { withExportMutationLock, loadErasureLedger, excludedByErasure, ledgerSha256 } from '../../scripts/local-repair-export-erasure.mjs';

const require = createRequire(new URL('../../packages/legacy-importer/package.json', import.meta.url));
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credentialPath) throw new Error('GOOGLE_APPLICATION_CREDENTIALS_REQUIRED');
const out = resolve('data/private/existing-repairs');
await mkdir(out, { recursive: true, mode: 0o700 });
await withExportMutationLock(out, async () => {
const erasureLedger = await loadErasureLedger(out);
const keyPath = resolve(out, 'pseudonym.key');
let key;
try { key = await readFile(keyPath); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
  key = randomBytes(32); await writeFile(keyPath, key, { flag: 'wx', mode: 0o600 });
}
const token = (namespace, id) => createHmac('sha256', key).update(`${namespace}:${id}`).digest('hex');
const iso = (value) => {
  const date = value?.toDate?.() ?? (typeof value === 'string' ? new Date(value) : null);
  return date instanceof Date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
};
const categories = { '기타': 'other', '타이어&튜브': 'wheel_tire', '타이어': 'wheel_tire',
  '프레임': 'seat_frame', '시트': 'seat_frame', '배터리': 'battery', '제동장치': 'brakes',
  '브레이크': 'brakes', '구동장치': 'other', '전자제어': 'controls' };
const app = initializeApp({ credential: cert(JSON.parse(await readFile(credentialPath, 'utf8'))) });
const db = getFirestore(app);
const [repairs, devices, canonical, users, canonicalDevices, canonicalPeople] = await Promise.all([
  db.collection('repairs').get(), db.collection('vehicles').get(),
  db.collection('tenants/01a03b5d-d400-76ea-a478-7c676b7ca817/repairs').get(),
  db.collection('users').select('scopeTest', 'firebaseUid').get(),
  db.collection('tenants/01a03b5d-d400-76ea-a478-7c676b7ca817/devices').select('scopeTest').get(),
  db.collection('tenants/01a03b5d-d400-76ea-a478-7c676b7ca817/people').select('scopeTest').get(),
]);
const review = isReviewIdentity;
const reviewPeople = new Set([...users.docs, ...canonicalPeople.docs].filter((doc) => review(doc.id, doc.data())).map((doc) => doc.id));
const reviewUids = new Set(users.docs.filter((doc) => review(doc.id, doc.data())).map((doc) => doc.get('firebaseUid')).filter(Boolean));
const reviewDevices = new Set([...devices.docs, ...canonicalDevices.docs].filter((doc) => review(doc.id, doc.data()) || reviewPeople.has(doc.get('userId')) || reviewUids.has(doc.get('userId'))).map((doc) => doc.id));
const knownDevices = new Set(devices.docs.filter((doc) => !reviewDevices.has(doc.id)).map((doc) => doc.id));
const reviewMarkers = { devices: reviewDevices, people: reviewPeople, uids: reviewUids };
const canonicalCount = canonical.docs.filter((doc) => !excludedReviewRecord(doc.id, doc.data(), reviewMarkers)).length;
const reasons = {}; const rows = [];
for (const doc of repairs.docs) {
  const data = doc.data(); const occurredAt = iso(data.repairedAt); const recordedAt = iso(data.createdAt);
  // A native request may omit scopeTest; referenced review identities still exclude it.
  if (excludedReviewRecord(doc.id, data, reviewMarkers)) {
    reasons.app_store_review_fixture = (reasons.app_store_review_fixture ?? 0) + 1; continue;
  }
  const codes = Array.isArray(data.repairCategories) ? data.repairCategories.map((v) => categories[v]) : [];
  const reason = !knownDevices.has(data.vehicleId) ? 'unresolved_device' : !occurredAt || !recordedAt
    ? 'invalid_date' : typeof data.isAccident !== 'boolean' ? 'unknown_accident_flag'
    : codes.some((v) => !v) ? 'unknown_category' : null;
  if (reason) { reasons[reason] = (reasons[reason] ?? 0) + 1; continue; }
  const row = { eventKey: token('repair', doc.id), deviceGroup: token('device', data.vehicleId),
    occurredAt, recordedAt, accident: data.isAccident, components: [...new Set(codes)].sort() };
  if (excludedByErasure(row, erasureLedger)) {
    reasons.account_erasure = (reasons.account_erasure ?? 0) + 1;
    continue;
  }
  rows.push(row);
}
rows.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.eventKey.localeCompare(b.eventKey));
const payload = { schemaVersion: 'existing-repairs.offline.v1', scope: 'legacy_repairs_not_exposure',
  rows, excluded: reasons, sourceCount: repairs.size, canonicalCount };
const serialized = JSON.stringify(payload);
await writeFile(resolve(out, 'dataset.json'), serialized, { mode: 0o600 });
const componentCounts = {};
for (const row of rows) for (const component of row.components) componentCounts[component] = (componentCounts[component] ?? 0) + 1;
const manifest = { collectedAt: new Date().toISOString(), source: 'soo-ri read-only existing repairs',
  sourceCount: repairs.size, canonicalCount, eligible: rows.length, excluded: reasons,
  accidentTrue: rows.filter((row) => row.accident).length, deviceGroups: new Set(rows.map((row) => row.deviceGroup)).size,
  occurredAtMin: rows[0]?.occurredAt ?? null, occurredAtMax: rows.at(-1)?.occurredAt ?? null,
  componentCounts, datasetSha256: createHash('sha256').update(serialized).digest('hex'),
  containsContactsOrCoordinatesOrMemo: false, writesToFirebase: 0, erasureLedgerSha256: ledgerSha256(erasureLedger), pseudonymKeySha256: createHash('sha256').update(key).digest('hex') };
await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
console.log(JSON.stringify(manifest));
});
