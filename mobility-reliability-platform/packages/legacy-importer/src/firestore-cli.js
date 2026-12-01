#!/usr/bin/env node
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { buildCanonicalPlan } from './canonical-plan.js';
import { canonicalHash } from './index.js';

const SOURCE_COLLECTIONS = ['users', 'vehicles', 'repairs', 'selfChecks', 'guardians', 'repairStationsLegacy', 'user_welfare_reports', 'welfare_tasks'];

function parseArgs(argv) {
  const [command = 'plan', ...tokens] = argv;
  const options = { command };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith('--')) throw new Error(`UNKNOWN_ARGUMENT:${token}`);
    const name = token.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const value = tokens[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`MISSING_ARGUMENT_VALUE:${token}`);
    options[name] = value;
    index += 1;
  }
  return options;
}

const chunks = (values, size) => Array.from({ length: Math.ceil(values.length / size) }, (_, index) => values.slice(index * size, (index + 1) * size));

async function readSources(db) {
  const entries = await Promise.all(SOURCE_COLLECTIONS.map(async (name) => {
    const snapshot = await db.collection(name).get();
    return [name, snapshot.docs.map((doc) => ({ ...doc.data(), sourceDocId: doc.id }))];
  }));
  return Object.fromEntries(entries);
}

async function existingAuthUids(auth, users) {
  const candidates = [...new Set(users.map((user) => typeof user.firebaseUid === 'string' ? user.firebaseUid.trim() : '').filter(Boolean))];
  const found = new Set();
  for (const batch of chunks(candidates, 100)) {
    const result = await auth.getUsers(batch.map((uid) => ({ uid })));
    result.users.filter((user) => !user.disabled).forEach((user) => found.add(user.uid));
  }
  return found;
}

const sourceManifestHash = (collections) => canonicalHash(Object.fromEntries(Object.entries(collections).map(([name, docs]) => [name, docs.map((doc) => ({ id: doc.sourceDocId, hash: canonicalHash(doc) })).sort((a, b) => a.id.localeCompare(b.id))])));

const timestampKeys = new Set(['created_at', 'updated_at', 'occurred_at', 'recorded_at', 'started_at', 'completed_at', 'valid_from', 'valid_to', 'purchased_at', 'manufactured_at', 'migration_epoch']);
function firestoreValue(value, key = '') {
  if (value == null) return value;
  if (timestampKeys.has(key) && typeof value === 'string') return Timestamp.fromDate(new Date(value));
  if (Array.isArray(value)) return value.map((item) => firestoreValue(item));
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, firestoreValue(child, childKey)]));
  return value;
}

async function classifyWrites(db, writes) {
  const existing = new Map();
  for (const batch of chunks(writes, 100)) {
    const snapshots = await db.getAll(...batch.map((write) => db.doc(write.path)));
    snapshots.forEach((snapshot) => existing.set(snapshot.ref.path, snapshot));
  }
  const missing = [];
  const unchanged = [];
  const conflicts = [];
  for (const write of writes) {
    const snapshot = existing.get(write.path);
    if (!snapshot?.exists) missing.push(write);
    else if (snapshot.get('migration_content_hash') === write.contentHash) unchanged.push(write);
    else conflicts.push({ path: write.path });
  }
  return { missing, unchanged, conflicts };
}

async function applyMissing(db, writes) {
  const writer = db.bulkWriter();
  const failures = [];
  writer.onWriteError((error) => {
    failures.push({ path: error.documentRef.path, code: error.code });
    return false;
  });
  for (const write of writes) writer.create(db.doc(write.path), firestoreValue(write.data));
  await writer.close();
  if (failures.length) throw new Error(`WRITE_FAILURE:${failures.length}:${failures[0].path}`);
}

function safeSummary(plan, classification, sourceHash, operation) {
  return {
    operation, projectId: 'soo-ri', tenantId: plan.tenantId, importRunId: plan.runId,
    manifestHash: plan.manifestHash, sourceManifestHash: sourceHash,
    sourceCounts: plan.sourceCounts, mappedCounts: plan.mappedCounts,
    issueReasonCounts: plan.issueReasonCounts, plannedWrites: plan.writes.length,
    missingWrites: classification.missing.length, unchangedWrites: classification.unchanged.length,
    conflicts: classification.conflicts.length,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!['plan', 'apply', 'verify'].includes(options.command)) throw new Error('COMMAND_MUST_BE_PLAN_APPLY_OR_VERIFY');
  if (options.project !== 'soo-ri') throw new Error('EXPLICIT_PROJECT_SOO_RI_REQUIRED');
  if (!options.tenantId) throw new Error('TENANT_ID_REQUIRED');
  if (process.env.FIRESTORE_EMULATOR_HOST && options.command === 'apply' && options.project === 'soo-ri') throw new Error('LIVE_PROJECT_APPLY_WITH_EMULATOR_FORBIDDEN');
  const app = getApps().find((candidate) => candidate.name === 'canonical-migration')
    ?? initializeApp({ credential: applicationDefault(), projectId: options.project }, 'canonical-migration');
  const db = getFirestore(app);
  const collections = await readSources(db);
  const beforeSourceHash = sourceManifestHash(collections);
  const authUids = await existingAuthUids(getAuth(app), collections.users);
  const plan = buildCanonicalPlan({ tenantId: options.tenantId, institutionName: options.institutionName ?? '성동구', migrationEpoch: options.migrationEpoch, authUids, collections });
  const classification = await classifyWrites(db, plan.writes);
  if (classification.conflicts.length) throw new Error(`CANONICAL_CONFLICT:${classification.conflicts.length}:${classification.conflicts[0].path}`);
  if (options.command === 'plan') {
    process.stdout.write(`${JSON.stringify(safeSummary(plan, classification, beforeSourceHash, 'dry-run'), null, 2)}\n`);
    return;
  }
  if (options.expectedManifestHash !== plan.manifestHash) throw new Error('EXPECTED_MANIFEST_HASH_MISMATCH');
  if (options.command === 'apply') {
    await applyMissing(db, classification.missing);
    const afterCollections = await readSources(db);
    if (sourceManifestHash(afterCollections) !== beforeSourceHash) throw new Error('LEGACY_SOURCE_CHANGED_DURING_APPLY');
  }
  const verified = await classifyWrites(db, plan.writes);
  if (verified.missing.length || verified.conflicts.length) throw new Error(`VERIFY_FAILED:${verified.missing.length}:${verified.conflicts.length}`);
  process.stdout.write(`${JSON.stringify(safeSummary(plan, verified, beforeSourceHash, options.command === 'apply' ? 'applied-and-verified' : 'verified'), null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'MIGRATION_FAILED'}\n`);
  process.exitCode = 1;
});
