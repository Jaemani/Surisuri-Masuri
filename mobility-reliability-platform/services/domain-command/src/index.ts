import { onRequest } from 'firebase-functions/v2/https';
import { managePreciseLocationConsentHandler } from './precise-location-consent.js';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { accountDeletionHandler, AccountDeletionStore, runDeletionWorker } from './account-deletion-store.js';
import { eraseFirebaseAccountPersonalData, purgeExpiredRepairDisputes } from './account-erasure-firebase.js';
import { appendSubsidyTransactionHandler, createRepairRequestHandler, endTelemetryTripHandler, registerAppInstallationHandler, startTelemetryTripHandler, transitionRepairRequestHandler } from './http.js';
import { getConsoleOperationsSnapshotHandler, getMobileProductSnapshotHandler } from './projection-http.js';

export { DomainCommandKernel, commandBodyHash } from './kernel.js';
export { InMemoryCommandStore } from './store.js';
export { FirestoreDomainCommandStore } from './firebase-store.js';
export { resolveActorContext, createRepairRequestHandler, transitionRepairRequestHandler, appendSubsidyTransactionHandler, registerAppInstallationHandler, startTelemetryTripHandler, endTelemetryTripHandler } from './http.js';
export { FirestoreProductProjectionStore } from './projection-store.js';
export * from './device-timeline-projector.js';
export * from './device-state-projector.js';
export * from './device-state-projection-store.js';
export { getMobileProductSnapshotHandler, getConsoleOperationsSnapshotHandler } from './projection-http.js';
export * from './projection-types.js';
export * from './types.js';

export const createRepairRequest = onRequest({ cors: false }, createRepairRequestHandler as never);
export const transitionRepairRequest = onRequest({ cors: false }, transitionRepairRequestHandler as never);
export const appendSubsidyTransaction = onRequest({ cors: false }, appendSubsidyTransactionHandler as never);
// Native clients authenticate with Firebase ID + App Check tokens, not Cloud Run IAM.
// Only transport invocation is public; each handler enforces its own identity/tenant gates.
export const startTelemetryTrip = onRequest({ cors: false, invoker: 'public' }, startTelemetryTripHandler as never);
export const endTelemetryTrip = onRequest({ cors: false, invoker: 'public' }, endTelemetryTripHandler as never);
export const registerAppInstallation = onRequest({ cors: false, invoker: 'public' }, registerAppInstallationHandler as never);
export const getMobileProductSnapshot = onRequest({ cors: false }, getMobileProductSnapshotHandler as never);
export const getConsoleOperationsSnapshot = onRequest({ cors: false }, getConsoleOperationsSnapshotHandler as never);
export const manageAccountDeletion = onRequest({ cors: false, invoker: 'public' }, accountDeletionHandler as never);
export const managePreciseLocationConsent = onRequest({ cors: false, invoker: 'public' }, managePreciseLocationConsentHandler as never);
export const processAccountDeletions = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Asia/Seoul', timeoutSeconds: 540, maxInstances: 1 }, async () => {
  if (process.env.ACCOUNT_DELETION_ENABLED !== 'true') return;
  const db = getFirestore(getApps().length ? getApp() : initializeApp());
  const store = new AccountDeletionStore(db);
  await store.cleanupCompleted();
  await runDeletionWorker(store, (request, assertLease) => eraseFirebaseAccountPersonalData(db, request, assertLease));
  await store.cleanupCompleted();
  await purgeExpiredRepairDisputes(db, Date.now());
});
