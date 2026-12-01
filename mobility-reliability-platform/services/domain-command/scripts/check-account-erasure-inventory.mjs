// READ ONLY: no delete, update, import, write, phone/name/UID output or account listing.
import { readFileSync } from 'node:fs';
import { cert, initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const args = process.argv.slice(2);
if (args[0] !== '--read-only' || !args[1]) throw new Error('Usage: node scripts/check-account-erasure-inventory.mjs --read-only /absolute/private/service-account.json');
const credentials = JSON.parse(readFileSync(args[1], 'utf8'));
if (credentials.project_id !== 'soo-ri') throw new Error('Unexpected project. Refusing inventory check.');
const app = initializeApp({ credential: cert(credentials), projectId: 'soo-ri' }, 'account-erasure-read-only');
const db = getFirestore(app);
const report = { checkedAt: new Date().toISOString(), mode: 'read-only', project: 'soo-ri', collections: [], tenantCollections: [], storage: null };
try {
  for (const collection of args.includes('--storage-only') ? [] : await db.listCollections()) {
    const [count, sample] = await Promise.all([collection.count().get(), collection.limit(5).get()]);
    report.collections.push({ collection: collection.id, documentCount: count.data().count, sampledFieldNames: [...new Set(sample.docs.flatMap((doc) => Object.keys(doc.data())))].sort() });
    if (collection.id === 'tenants') {
      const tenants = await collection.limit(20).get();
      for (const tenant of tenants.docs) {
        for (const child of await tenant.ref.listCollections()) {
          const [childCount, childSample] = await Promise.all([child.count().get(), child.limit(5).get()]);
          report.tenantCollections.push({ collection: child.id, documentCount: childCount.data().count, sampledFieldNames: [...new Set(childSample.docs.flatMap((doc) => Object.keys(doc.data())))].sort() });
        }
      }
    }
  }
  let metadata;
  try { [metadata] = await getStorage(app).bucket('soo-ri-telemetry-raw').getMetadata(); }
  catch {
    const access = await app.options.credential.getAccessToken();
    const response = await fetch('https://storage.googleapis.com/storage/v1/b/soo-ri-telemetry-raw?fields=softDeletePolicy,lifecycle,retentionPolicy,versioning', { headers: { Authorization: `Bearer ${access.access_token}` }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw Object.assign(new Error('Metadata unavailable'), { code: `HTTP_${response.status}` });
    metadata = await response.json();
  }
  report.storage = { softDeletePolicy: metadata.softDeletePolicy ?? null, lifecycle: metadata.lifecycle ?? null,
    retentionPolicy: metadata.retentionPolicy ? { retentionPeriod: metadata.retentionPolicy.retentionPeriod, isLocked: metadata.retentionPolicy.isLocked } : null,
    versioning: metadata.versioning ?? null };
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  // Provider messages may contain identity/object information. Emit only a generic failure.
  console.error('Read-only inventory could not be completed; no data was changed.');
  const code = error && typeof error === 'object' && 'code' in error ? error.code : 'UNKNOWN';
  console.log(JSON.stringify({ ...report, complete: false, errorCode: typeof code === 'number' || typeof code === 'string' && /^[a-zA-Z0-9_/-]+$/.test(code) ? code : 'UNKNOWN' }, null, 2));
  process.exitCode = 1;
} finally { await deleteApp(app); }
