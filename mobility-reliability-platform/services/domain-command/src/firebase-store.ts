import {
  FieldValue,
  Timestamp,
  getFirestore,
  type DocumentData,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { DomainCommandError, deterministicId, uuidV7 } from './canonical.js';
import { DomainCommandKernel } from './kernel.js';
import type {
  ActorContext,
  AppendSubsidyTransactionCommand,
  CommandResult,
  CreateRepairRequestCommand,
  DomainEvent,
  EndTelemetryTripCommand,
  RegisterAppInstallationCommand,
  RepairWorkOrder,
  StartTelemetryTripCommand,
  SubsidySummary,
  TelemetryTrip,
  TransitionRepairRequestCommand,
} from './types.js';
import type { CommandStore } from './store.js';
import { activeWindow, expiredOrInvalid, timestampMillis } from './validity.js';

const zeroSummary = (command: AppendSubsidyTransactionCommand): SubsidySummary => ({
  accountId: command.accountId,
  personId: command.personId,
  policyVersionId: command.policyVersionId,
  allocatedKrw: 0,
  adjustmentKrw: 0,
  reservedKrw: 0,
  executedKrw: 0,
  availableKrw: 0,
  reservedByWorkOrder: {},
});

export class FirestoreDomainCommandStore implements CommandStore {
  private readonly kernel = new DomainCommandKernel();

  constructor(private readonly db: Firestore = getFirestore()) {}

  async createRepair(input: { actor: ActorContext; command: CreateRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedRepairId = uuidV7();
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const tenantRef = this.tenantRef(input.actor.tenantId);
    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get(idemRef);
      const replay = this.replay(existing, input.bodyHash, 'create_repair_request', input.actor);
      if (replay) return replay;

      const beneficiaryRef = tenantRef.collection('people').doc(input.command.beneficiaryId);
      const deviceRef = tenantRef.collection('devices').doc(input.command.deviceId);
      const assignmentQuery = tenantRef.collection('deviceAssignments')
        .where('tenant_id', '==', input.actor.tenantId)
        .where('person_id', '==', input.command.beneficiaryId)
        .where('device_id', '==', input.command.deviceId)
        .where('status', '==', 'active')
        .limit(1);
      const [beneficiarySnapshot, deviceSnapshot, assignmentSnapshot] = await Promise.all([
        tx.get(beneficiaryRef),
        tx.get(deviceRef),
        tx.get(assignmentQuery),
      ]);
      this.assertTenantEntity(beneficiarySnapshot, input.actor.tenantId, 'person_id', input.command.beneficiaryId, 'BENEFICIARY_NOT_FOUND');
      this.assertTenantEntity(deviceSnapshot, input.actor.tenantId, 'device_id', input.command.deviceId, 'DEVICE_NOT_FOUND');
      if (assignmentSnapshot.empty) throw new DomainCommandError('DEVICE_ASSIGNMENT_NOT_FOUND', 'The device is not actively assigned to this beneficiary.', 409);
      await this.assertGuardianRelationship(tx, input.actor, input.command.beneficiaryId);

      const mutation = this.kernel.createRepair({ actor: input.actor, command: input.command, idempotencyKey: input.idempotencyKey, resourceId: proposedRepairId, eventId: proposedEventId });
      const repairRef = this.repairRef(input.actor.tenantId, mutation.workOrder.id);
      const eventId = mutation.event.eventId;
      const eventRef = this.eventRef(input.actor.tenantId, eventId);
      tx.create(repairRef, this.repairData(mutation.workOrder));
      tx.create(eventRef, this.eventData(mutation.event));
      tx.create(repairRef.collection('statusHistory').doc(eventId), this.eventData(mutation.event));
      tx.create(idemRef, this.idempotencyData(input.bodyHash, mutation.result, input.actor));
      return mutation.result;
    });
  }

  async transitionRepair(input: { actor: ActorContext; command: TransitionRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const repairRef = this.repairRef(input.actor.tenantId, input.command.repairRequestId);
    return this.db.runTransaction(async (tx) => {
      const [existing, repairSnapshot] = await Promise.all([tx.get(idemRef), tx.get(repairRef)]);
      const replay = this.replay(existing, input.bodyHash, 'transition_repair_request', input.actor);
      if (replay) return replay;
      if (!repairSnapshot.exists) throw new DomainCommandError('REPAIR_NOT_FOUND', 'Repair request not found.', 404);
      const current = this.decodeRepair(repairSnapshot.data());
      if (current.tenantId !== input.actor.tenantId) throw new DomainCommandError('REPAIR_NOT_FOUND', 'Repair request not found.', 404);
      await this.assertRepairActor(tx, input.actor, current, input.command);

      if (input.command.toStatus === 'assigned') {
        if (!input.command.repairStationId) throw new DomainCommandError('REPAIR_STATION_REQUIRED', 'An assigned repair needs a repair station.');
        if (!input.command.repairerFirebaseUid) throw new DomainCommandError('REPAIRER_REQUIRED', 'An assigned repair needs a repairer identity.');
        await this.assertActiveRepairStation(tx, input.actor.tenantId, input.command.repairStationId);
        await this.assertActiveRepairer(tx, input.actor.tenantId, input.command.repairStationId, input.command.repairerFirebaseUid);
      }
      if (input.command.toStatus === 'center_verified' && current.publicFundingInvolved && !input.command.subsidyAccountId) {
        throw new DomainCommandError('SUBSIDY_ACCOUNT_REQUIRED', 'Publicly funded verification requires the subsidy account used for the decision.');
      }
      if (input.command.subsidyAccountId) {
        const account = await tx.get(this.summaryRef(input.actor.tenantId, input.command.subsidyAccountId));
        const data = account.data();
        if (!account.exists || data?.tenant_id !== input.actor.tenantId || data.account_id !== input.command.subsidyAccountId || data.person_id !== current.beneficiaryId || data.status !== 'active' || typeof data.policy_version_id !== 'string' || !data.policy_version_id) {
          throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The subsidy decision does not belong to the repair beneficiary.', 409);
        }
      }
      if (input.command.toStatus === 'center_verified' && current.publicFundingInvolved) {
        if (!input.command.subsidyDecisionId || !input.command.subsidyAccountId) throw new DomainCommandError('SUBSIDY_DECISION_REQUIRED', 'Publicly funded verification requires a recorded subsidy decision.');
        const decision = await tx.get(this.tenantRef(input.actor.tenantId).collection('subsidyDecisions').doc(input.command.subsidyDecisionId));
        const data = decision.data();
        if (!decision.exists || data?.tenant_id !== input.actor.tenantId || data.decision_id !== input.command.subsidyDecisionId || data.work_order_id !== current.id || data.account_id !== input.command.subsidyAccountId || data.person_id !== current.beneficiaryId || data.status !== 'approved' || !Number.isSafeInteger(data.approved_amount_krw) || data.approved_amount_krw < (current.billedAmountKrw ?? 0)) {
          throw new DomainCommandError('SUBSIDY_DECISION_MISMATCH', 'The approved subsidy decision does not match this repair, account, beneficiary, or billed amount.', 409);
        }
      }

      const mutation = this.kernel.transitionRepair({ actor: input.actor, command: input.command, current, idempotencyKey: input.idempotencyKey, eventId: proposedEventId });
      const eventId = mutation.event.eventId;
      const eventRef = this.eventRef(input.actor.tenantId, eventId);
      tx.update(repairRef, this.repairData(mutation.workOrder));
      tx.create(eventRef, this.eventData(mutation.event));
      tx.create(repairRef.collection('statusHistory').doc(eventId), this.eventData(mutation.event));
      if (mutation.workOrder.status === 'completed') {
        const historyRef = this.repairHistoryRef(input.actor.tenantId, eventId);
        tx.create(historyRef, this.completedRepairData(mutation.workOrder, eventId));
        mutation.workOrder.workItems?.forEach((item, index) => tx.create(historyRef.collection('items').doc(`item-${String(index + 1).padStart(2, '0')}`), this.completedRepairItemData(input.actor.tenantId, eventId, item, index)));
      }
      tx.create(idemRef, this.idempotencyData(input.bodyHash, mutation.result, input.actor));
      return mutation.result;
    });
  }

  async appendSubsidy(input: { actor: ActorContext; command: AppendSubsidyTransactionCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedTransactionId = uuidV7();
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const summaryRef = this.summaryRef(input.actor.tenantId, input.command.accountId);
    return this.db.runTransaction(async (tx) => {
      const [existing, summarySnapshot, personSnapshot, policySnapshot] = await Promise.all([
        tx.get(idemRef),
        tx.get(summaryRef),
        tx.get(this.tenantRef(input.actor.tenantId).collection('people').doc(input.command.personId)),
        tx.get(this.tenantRef(input.actor.tenantId).collection('subsidyPolicies').doc(input.command.policyVersionId)),
      ]);
      const replay = this.replay(existing, input.bodyHash, 'append_subsidy_transaction', input.actor);
      if (replay) return replay;
      this.assertTenantEntity(personSnapshot, input.actor.tenantId, 'person_id', input.command.personId, 'BENEFICIARY_NOT_FOUND');
      this.assertTenantEntity(policySnapshot, input.actor.tenantId, 'policy_version_id', input.command.policyVersionId, 'SUBSIDY_POLICY_NOT_FOUND');
      if (policySnapshot.data()?.status !== 'active') throw new DomainCommandError('SUBSIDY_POLICY_INACTIVE', 'The subsidy policy is not active.', 409);

      if (summarySnapshot.exists) {
        const accountData = summarySnapshot.data();
        if (accountData?.tenant_id !== input.actor.tenantId || accountData.account_id !== input.command.accountId || accountData.person_id !== input.command.personId || accountData.policy_version_id !== input.command.policyVersionId || accountData.status !== 'active') {
          throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The subsidy account is not active or does not match the transaction scope.', 409);
        }
      }

      let workOrder: RepairWorkOrder | undefined;
      if (input.command.workOrderId) {
        const repairSnapshot = await tx.get(this.repairRef(input.actor.tenantId, input.command.workOrderId));
        if (!repairSnapshot.exists) throw new DomainCommandError('REPAIR_NOT_FOUND', 'Repair request not found.', 404);
        workOrder = this.decodeRepair(repairSnapshot.data());
        if (workOrder.beneficiaryId !== input.command.personId) throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The subsidy account does not belong to the repair beneficiary.', 409);
        if (!workOrder.publicFundingInvolved) throw new DomainCommandError('PUBLIC_FUNDING_NOT_ENABLED', 'This repair is not eligible for a public subsidy transaction.', 409);
        if (input.command.transactionType === 'reservation' && workOrder.requestedAmountKrw !== undefined && input.command.amountKrw > workOrder.requestedAmountKrw) throw new DomainCommandError('RESERVATION_EXCEEDS_REQUEST', 'The reservation exceeds the requested public-funding amount.', 409);
        if (input.command.transactionType === 'execution') {
          if (!['center_verified', 'completed'].includes(workOrder.status)) throw new DomainCommandError('EXECUTION_STATUS_INVALID', 'Subsidy execution requires center-verified repair evidence.', 409);
          if (!workOrder.subsidyAccountId || workOrder.subsidyAccountId !== input.command.accountId) throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'Execution must use the subsidy account recorded by center verification.', 409);
          if (workOrder.billedAmountKrw !== undefined && input.command.amountKrw > workOrder.billedAmountKrw) throw new DomainCommandError('EXECUTION_EXCEEDS_BILL', 'The execution exceeds the repairer-submitted amount.', 409);
        }
      }

      const currentSummary = summarySnapshot.exists ? this.decodeSummary(summarySnapshot.data()) : zeroSummary(input.command);
      if (summarySnapshot.exists && (currentSummary.accountId !== input.command.accountId || currentSummary.personId !== input.command.personId || currentSummary.policyVersionId !== input.command.policyVersionId)) {
        throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The transaction scope does not match the existing subsidy account.', 409);
      }
      if (input.command.transactionType === 'reversal') {
        if (!input.command.reversesTransactionId || !input.command.workOrderId) throw new DomainCommandError('REVERSAL_ORIGINAL_REQUIRED', 'A reversal must reference an execution transaction.');
        const original = await tx.get(this.ledgerRef(input.actor.tenantId, input.command.accountId, input.command.reversesTransactionId));
        const data = original.data();
        if (!original.exists || data?.transaction_type !== 'execution' || data.amount_krw !== input.command.amountKrw || data.work_order_id !== input.command.workOrderId) {
          throw new DomainCommandError('INVALID_REVERSAL', 'Reversal must reference the exact execution transaction.', 409);
        }
        const reversalQuery = await tx.get(summaryRef.collection('transactions').where('reverses_transaction_id', '==', input.command.reversesTransactionId).limit(1));
        if (!reversalQuery.empty) throw new DomainCommandError('DUPLICATE_REVERSAL', 'The execution transaction has already been reversed.', 409);
      }

      const mutation = this.kernel.appendSubsidy({ actor: input.actor, command: input.command, currentSummary, idempotencyKey: input.idempotencyKey, transactionId: proposedTransactionId, eventId: proposedEventId });
      const ledgerRef = this.ledgerRef(input.actor.tenantId, input.command.accountId, mutation.transaction.transactionId);
      const eventId = mutation.event.eventId;
      tx.create(ledgerRef, this.transactionData(mutation.transaction));
      tx.set(summaryRef, this.summaryData(input.actor.tenantId, mutation.summary, input.actor.uid), { merge: true });
      tx.create(this.eventRef(input.actor.tenantId, eventId), this.eventData(mutation.event));
      tx.create(idemRef, this.idempotencyData(input.bodyHash, mutation.result, input.actor));
      return mutation.result;
    });
  }

  async startTelemetryTrip(input: { actor: ActorContext; command: StartTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedTripId = uuidV7();
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const tenantRef = this.tenantRef(input.actor.tenantId);
    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get(idemRef);
      const replay = this.replay(existing, input.bodyHash, 'start_telemetry_trip', input.actor);
      if (replay) return replay;
      await this.assertActiveBeneficiaryMembership(tx, input.actor);
      if (!input.actor.personId || !input.actor.roles.includes('beneficiary') || !input.actor.appId) throw new DomainCommandError('TELEMETRY_AUTHORIZATION_FAILED', 'The telemetry authorization snapshot is not valid.', 403);

      const personRef = tenantRef.collection('people').doc(input.actor.personId);
      const deviceRef = tenantRef.collection('devices').doc(input.command.deviceId);
      const installationRef = tenantRef.collection('appInstallations').doc(input.command.installationId);
      const consentRef = tenantRef.collection('consentRevisions').doc(input.command.consentRevisionId);
      const consentStateRef = tenantRef.collection('consentStates').doc(consentStateDocumentId(input.actor.personId, 'precise_location'));
      const assignmentQuery = tenantRef.collection('deviceAssignments')
        .where('tenant_id', '==', input.actor.tenantId)
        .where('person_id', '==', input.actor.personId)
        .where('device_id', '==', input.command.deviceId)
        .where('status', '==', 'active')
        .limit(2);
      const [personSnapshot, deviceSnapshot, assignmentSnapshot, installationSnapshot, consentSnapshot, consentStateSnapshot] = await Promise.all([
        tx.get(personRef), tx.get(deviceRef), tx.get(assignmentQuery), tx.get(installationRef), tx.get(consentRef), tx.get(consentStateRef),
      ]);
      this.assertTenantEntity(personSnapshot, input.actor.tenantId, 'person_id', input.actor.personId, 'BENEFICIARY_NOT_FOUND');
      this.assertTenantEntity(deviceSnapshot, input.actor.tenantId, 'device_id', input.command.deviceId, 'DEVICE_NOT_FOUND');
      if (assignmentSnapshot.size !== 1) throw new DomainCommandError('DEVICE_ASSIGNMENT_NOT_FOUND', 'A unique device assignment is required.', 403);
      const assignment = assignmentSnapshot.docs[0]!.data();
      const assignmentId = assignment.assignment_id;
      const now = Date.now();
      // Match the gateway's canonical assignment contract before starting capture.
      if (!['primary_user', 'temporary_user'].includes(assignment.assignment_type)) throw new DomainCommandError('DEVICE_ASSIGNMENT_NOT_FOUND', 'The device assignment has no supported user relationship type.', 403);
      if (typeof assignmentId !== 'string' || assignmentId !== assignmentSnapshot.docs[0]!.id || assignment.tenant_id !== input.actor.tenantId || assignment.person_id !== input.actor.personId || assignment.device_id !== input.command.deviceId || assignment.status !== 'active' || !this.activeWindow(assignment.valid_from, assignment.valid_to, now)) throw new DomainCommandError('DEVICE_ASSIGNMENT_NOT_FOUND', 'The device is not actively assigned to this beneficiary.', 403);

      const installation = installationSnapshot.data();
      if (!installationSnapshot.exists || installation?.tenant_id !== input.actor.tenantId || installation.installation_id !== input.command.installationId || installation.firebase_uid !== input.actor.uid || installation.app_check_app_id !== input.actor.appId || installation.status !== 'active' || installation.revoked_at !== undefined && installation.revoked_at !== null) throw new DomainCommandError('APP_INSTALLATION_MISMATCH', 'The app installation is not registered for this beneficiary.', 403);
      const consent = consentSnapshot.data();
      const consentState = consentStateSnapshot.data();
      if (!consentSnapshot.exists || consent?.tenant_id !== input.actor.tenantId || consent.consent_revision_id !== input.command.consentRevisionId || consent.person_id !== input.actor.personId || consent.purpose_code !== 'precise_location' || consent.status !== 'granted' || this.firestoreMillis(consent.granted_at) === undefined || this.firestoreMillis(consent.granted_at)! > now || consent.withdrawn_at !== undefined && consent.withdrawn_at !== null || this.expired(consent.expires_at, now)) throw new DomainCommandError('PRECISE_LOCATION_CONSENT_REQUIRED', 'Current precise location consent is required.', 403);
      if (!consentStateSnapshot.exists || consentState?.tenant_id !== input.actor.tenantId || consentState.person_id !== input.actor.personId || consentState.purpose_code !== 'precise_location' || consentState.current_revision_id !== input.command.consentRevisionId || consentState.status !== 'granted' || this.firestoreMillis(consentState.effective_at) === undefined || this.firestoreMillis(consentState.effective_at)! > now || this.expired(consentState.expires_at, now)) throw new DomainCommandError('PRECISE_LOCATION_CONSENT_REQUIRED', 'Current precise location consent is required.', 403);

      const startedAt = new Date(now);
      const trip: TelemetryTrip = { tripId: proposedTripId, tenantId: input.actor.tenantId, deviceId: input.command.deviceId, personId: input.actor.personId, deviceAssignmentId: assignmentId, installationId: input.command.installationId, clientSessionId: input.command.clientSessionId, consentRevisionId: input.command.consentRevisionId, startedAt: startedAt.toISOString(), ingestExpiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(), captureMode: input.command.captureMode, status: 'recording' };
      const event: DomainEvent = { eventId: proposedEventId, eventType: 'telemetry_trip_started', tenantId: input.actor.tenantId, aggregateType: 'telemetry_trip', aggregateId: proposedTripId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: trip.startedAt, payload: { tripId: trip.tripId, deviceId: trip.deviceId, personId: trip.personId, deviceAssignmentId: trip.deviceAssignmentId, installationId: trip.installationId, clientSessionId: trip.clientSessionId, consentRevisionId: trip.consentRevisionId, captureMode: trip.captureMode, idempotencyKey: input.idempotencyKey } };
      const result: CommandResult = { commandType: 'start_telemetry_trip', tenantId: trip.tenantId, resourceId: trip.tripId, tripId: trip.tripId, deviceId: trip.deviceId, installationId: trip.installationId, consentRevisionId: trip.consentRevisionId, clientSessionId: trip.clientSessionId, eventId: event.eventId, status: trip.status };
      const tripRef = tenantRef.collection('trips').doc(trip.tripId);
      tx.create(tripRef, this.telemetryTripData(trip));
      tx.create(this.eventRef(input.actor.tenantId, event.eventId), this.eventData(event));
      tx.create(idemRef, this.idempotencyData(input.bodyHash, result, input.actor));
      return result;
    });
  }

  async registerAppInstallation(input: { actor: ActorContext; command: RegisterAppInstallationCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const installationRef = this.tenantRef(input.actor.tenantId).collection('appInstallations').doc(input.command.installationId);
    return this.db.runTransaction(async (tx) => {
      const [existingIdempotency, existingInstallation] = await Promise.all([tx.get(idemRef), tx.get(installationRef)]);
      const replay = this.replay(existingIdempotency, input.bodyHash, 'register_app_installation', input.actor);
      if (replay) return replay;
      await this.assertActiveBeneficiaryMembership(tx, input.actor);
      if (!input.actor.personId || !input.actor.appId) throw new DomainCommandError('TELEMETRY_AUTHORIZATION_FAILED', 'The app installation cannot be bound to this user.', 403);
      const current = existingInstallation.data();
      if (existingInstallation.exists && (current?.tenant_id !== input.actor.tenantId || current.installation_id !== input.command.installationId || current.firebase_uid !== input.actor.uid || current.app_check_app_id !== input.actor.appId || current.status !== 'active')) throw new DomainCommandError('APP_INSTALLATION_MISMATCH', 'The app installation is already registered to another user.', 409);
      const now = new Date();
      if (!existingInstallation.exists) {
        tx.create(installationRef, { schema_version: 1, tenant_id: input.actor.tenantId, installation_id: input.command.installationId, firebase_uid: input.actor.uid, app_check_app_id: input.actor.appId, status: 'active', revision: 1, registered_at: Timestamp.fromDate(now), created_at: Timestamp.fromDate(now), updated_at: Timestamp.fromDate(now), source: 'native' });
      }
      const event: DomainEvent = { eventId: proposedEventId, eventType: 'app_installation_registered', tenantId: input.actor.tenantId, aggregateType: 'app_installation', aggregateId: input.command.installationId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: now.toISOString(), payload: { installationId: input.command.installationId, appId: input.actor.appId, personId: input.actor.personId, idempotencyKey: input.idempotencyKey } };
      const result: CommandResult = { commandType: 'register_app_installation', tenantId: input.actor.tenantId, resourceId: input.command.installationId, eventId: event.eventId };
      tx.create(this.eventRef(input.actor.tenantId, event.eventId), this.eventData(event));
      tx.create(idemRef, this.idempotencyData(input.bodyHash, result, input.actor));
      return result;
    });
  }

  async endTelemetryTrip(input: { actor: ActorContext; command: EndTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const proposedEventId = uuidV7();
    const idemRef = this.idemRef(input.actor.tenantId, input.idempotencyKey);
    const tripRef = this.tenantRef(input.actor.tenantId).collection('trips').doc(input.command.tripId);
    return this.db.runTransaction(async (tx) => {
      const [existing, tripSnapshot] = await Promise.all([tx.get(idemRef), tx.get(tripRef)]);
      const replay = this.replay(existing, input.bodyHash, 'end_telemetry_trip', input.actor);
      if (replay) return replay;
      await this.assertActiveBeneficiaryMembership(tx, input.actor);
      if (!input.actor.personId || !input.actor.roles.includes('beneficiary')) throw new DomainCommandError('TELEMETRY_AUTHORIZATION_FAILED', 'Only an identified beneficiary can end a telemetry trip.', 403);
      if (!tripSnapshot.exists) throw new DomainCommandError('TELEMETRY_TRIP_NOT_FOUND', 'Telemetry trip not found.', 404);
      const current = this.decodeTelemetryTrip(tripSnapshot.data());
      if (current.tripId !== input.command.tripId || current.tenantId !== input.actor.tenantId || current.personId !== input.actor.personId || current.clientSessionId !== input.command.clientSessionId) throw new DomainCommandError('TELEMETRY_TRIP_NOT_FOUND', 'Telemetry trip not found.', 404);
      if (current.status !== 'recording') throw new DomainCommandError('TELEMETRY_TRIP_NOT_RECORDING', 'Telemetry trip is not recording.', 409);
      const endedAt = new Date();
      const next: TelemetryTrip = { ...current, status: 'ended', endedAt: endedAt.toISOString() };
      const event: DomainEvent = { eventId: proposedEventId, eventType: 'telemetry_trip_ended', tenantId: current.tenantId, aggregateType: 'telemetry_trip', aggregateId: current.tripId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: next.endedAt!, payload: { tripId: current.tripId, clientSessionId: current.clientSessionId, idempotencyKey: input.idempotencyKey } };
      const result: CommandResult = { commandType: 'end_telemetry_trip', tenantId: current.tenantId, resourceId: current.tripId, tripId: current.tripId, deviceId: current.deviceId, installationId: current.installationId, consentRevisionId: current.consentRevisionId, clientSessionId: current.clientSessionId, eventId: event.eventId, status: next.status };
      tx.update(tripRef, this.telemetryTripData(next));
      tx.create(this.eventRef(input.actor.tenantId, event.eventId), this.eventData(event));
      tx.create(idemRef, this.idempotencyData(input.bodyHash, result, input.actor));
      return result;
    });
  }

  private replay(snapshot: DocumentSnapshot, hash: string, commandType: CommandResult['commandType'], actor: ActorContext): CommandResult | undefined {
    if (!snapshot.exists) return undefined;
    const data = snapshot.data();
    if (data?.actor_uid !== actor.uid || data.actor_app_id !== (actor.appId ?? null) || data?.body_hash !== hash || data.command_type !== commandType || data.result?.tenant_id !== actor.tenantId) throw new DomainCommandError('IDEMPOTENCY_CONFLICT', 'The idempotency key was already used for a different command or identity.', 409);
    return { ...this.decodeResult(data.result), idempotent: true };
  }

  private async assertActiveBeneficiaryMembership(tx: Transaction, actor: ActorContext): Promise<void> {
    if (!actor.roles.includes('beneficiary') || !actor.personId) throw new DomainCommandError('ROLE_FORBIDDEN', 'Only an identified beneficiary can operate telemetry trips.', 403);
    const [tenantSnapshot, snapshot] = await Promise.all([
      tx.get(this.tenantRef(actor.tenantId)),
      tx.get(this.tenantRef(actor.tenantId).collection('memberships').doc(actor.uid)),
    ]);
    const data = snapshot.data();
    const tenant = tenantSnapshot.data();
    const now = Date.now();
    if (!tenantSnapshot.exists || tenant?.tenant_id !== actor.tenantId || tenant.status !== 'active' || !snapshot.exists || data?.tenant_id !== actor.tenantId || data.firebase_uid !== actor.uid || data.status !== 'active' || !Array.isArray(data.roles) || !data.roles.includes('beneficiary') || data.person_id !== actor.personId || !activeWindow(data.valid_from, data.valid_to, now)) throw new DomainCommandError('MEMBERSHIP_REQUIRED', 'The authenticated user is not an active beneficiary in this institution.', 403);
  }

  private activeWindow(from: unknown, to: unknown, now: number): boolean {
    return activeWindow(from, to, now);
  }

  private expired(value: unknown, now: number): boolean {
    return expiredOrInvalid(value, now);
  }

  private telemetryTripData(trip: TelemetryTrip): Record<string, unknown> {
    return compact({ schema_version: 1, trip_id: trip.tripId, tenant_id: trip.tenantId, device_id: trip.deviceId, person_id: trip.personId, device_assignment_id: trip.deviceAssignmentId, installation_id: trip.installationId, client_session_id: trip.clientSessionId, consent_revision_id: trip.consentRevisionId, started_at: Timestamp.fromDate(new Date(trip.startedAt)), ended_at: trip.endedAt ? Timestamp.fromDate(new Date(trip.endedAt)) : null, ingest_expires_at: Timestamp.fromDate(new Date(trip.ingestExpiresAt)), capture_mode: trip.captureMode, status: trip.status, source: 'native', updated_at: this.serverTimestamp() });
  }

  private decodeTelemetryTrip(data: DocumentData | undefined): TelemetryTrip {
    if (!data || typeof data.trip_id !== 'string' || typeof data.tenant_id !== 'string' || typeof data.device_id !== 'string' || typeof data.person_id !== 'string' || typeof data.device_assignment_id !== 'string' || typeof data.installation_id !== 'string' || typeof data.client_session_id !== 'string' || typeof data.consent_revision_id !== 'string' || (data.status !== 'recording' && data.status !== 'ended') || (data.capture_mode !== 'foreground' && data.capture_mode !== 'background')) throw new DomainCommandError('CORRUPT_TELEMETRY_TRIP', 'The telemetry trip document is invalid.', 500);
    const startedAt = this.firestoreMillis(data.started_at);
    const expiresAt = this.firestoreMillis(data.ingest_expires_at);
    const endedAt = data.ended_at === undefined || data.ended_at === null ? undefined : this.firestoreMillis(data.ended_at);
    if (startedAt === undefined || expiresAt === undefined || (data.status === 'ended' && endedAt === undefined)) throw new DomainCommandError('CORRUPT_TELEMETRY_TRIP', 'The telemetry trip document is invalid.', 500);
    return { tripId: data.trip_id, tenantId: data.tenant_id, deviceId: data.device_id, personId: data.person_id, deviceAssignmentId: data.device_assignment_id, installationId: data.installation_id, clientSessionId: data.client_session_id, consentRevisionId: data.consent_revision_id, startedAt: new Date(startedAt).toISOString(), ...(endedAt === undefined ? {} : { endedAt: new Date(endedAt).toISOString() }), ingestExpiresAt: new Date(expiresAt).toISOString(), captureMode: data.capture_mode, status: data.status };
  }

  private assertTenantEntity(snapshot: DocumentSnapshot, tenantId: string, idField: string, id: string, code: string) {
    const data = snapshot.data();
    if (!snapshot.exists || data?.tenant_id !== tenantId || (data[idField] !== undefined && data[idField] !== id)) throw new DomainCommandError(code, 'The referenced entity is not part of this institution.', 404);
  }

  private async assertGuardianRelationship(tx: Transaction, actor: ActorContext, beneficiaryId: string) {
    if (!actor.roles.includes('guardian') || actor.roles.some((role) => role === 'case_worker' || role === 'tenant_admin')) return;
    if (!actor.personId) throw new DomainCommandError('GUARDIAN_RELATIONSHIP_REQUIRED', 'A guardian membership must identify its person.', 403);
    const relationships = this.tenantRef(actor.tenantId).collection('personRelationships');
    const [forward, reverse] = await Promise.all([
      tx.get(relationships.where('tenant_id', '==', actor.tenantId).where('from_person_id', '==', actor.personId).where('to_person_id', '==', beneficiaryId).where('status', '==', 'active').limit(1)),
      tx.get(relationships.where('tenant_id', '==', actor.tenantId).where('from_person_id', '==', beneficiaryId).where('to_person_id', '==', actor.personId).where('status', '==', 'active').limit(1)),
    ]);
    if (forward.empty && reverse.empty) throw new DomainCommandError('GUARDIAN_RELATIONSHIP_REQUIRED', 'No active guardian relationship authorizes this request.', 403);
  }

  private async assertRepairActor(tx: Transaction, actor: ActorContext, workOrder: RepairWorkOrder, command: TransitionRepairRequestCommand) {
    if (['scheduled', 'in_progress', 'repairer_submitted'].includes(command.toStatus)) {
      if (!actor.roles.includes('repairer') || workOrder.repairerFirebaseUid !== actor.uid) throw new DomainCommandError('REPAIR_ASSIGNMENT_REQUIRED', 'This repair is not assigned to the authenticated repairer.', 403);
      return;
    }
    if (actor.roles.some((role) => role === 'case_worker' || role === 'tenant_admin')) return;
    if (actor.roles.includes('repairer')) {
      if (workOrder.repairerFirebaseUid !== actor.uid) throw new DomainCommandError('REPAIR_ASSIGNMENT_REQUIRED', 'This repair is not assigned to the authenticated repairer.', 403);
      return;
    }
    if (actor.roles.includes('beneficiary') && actor.personId === workOrder.beneficiaryId) return;
    if (actor.roles.includes('guardian')) {
      await this.assertGuardianRelationship(tx, actor, workOrder.beneficiaryId);
      return;
    }
    throw new DomainCommandError('RESOURCE_FORBIDDEN', 'This membership cannot change the repair request.', 403);
  }

  private async assertActiveRepairer(tx: Transaction, tenantId: string, repairStationId: string, uid: string) {
    const snapshot = await tx.get(this.tenantRef(tenantId).collection('memberships').doc(uid));
    const data = snapshot.data();
    const now = Date.now();
    if (
      !snapshot.exists
      || data?.tenant_id !== tenantId
      || data.firebase_uid !== uid
      || data.repair_station_id !== repairStationId
      || data.status !== 'active'
      || !Array.isArray(data.roles)
      || !data.roles.includes('repairer')
      || !activeWindow(data.valid_from, data.valid_to, now)
    ) throw new DomainCommandError('REPAIRER_NOT_FOUND', 'The selected repairer is not an active member of this repair station.', 409);
  }

  private async assertActiveRepairStation(tx: Transaction, tenantId: string, repairStationId: string) {
    const snapshot = await tx.get(this.tenantRef(tenantId).collection('repairStations').doc(repairStationId));
    const data = snapshot.data();
    if (!snapshot.exists || data?.tenant_id !== tenantId || data.repair_station_id !== repairStationId || data.status !== 'active') throw new DomainCommandError('REPAIR_STATION_NOT_FOUND', 'The selected repair station is not active in this institution.', 409);
  }

  private decodeRepair(data: DocumentData | undefined): RepairWorkOrder {
    if (!data || typeof data.work_order_id !== 'string' || typeof data.tenant_id !== 'string' || typeof data.status !== 'string' || !Number.isSafeInteger(data.revision)) throw new DomainCommandError('CORRUPT_REPAIR_DOCUMENT', 'The repair work-order document is invalid.', 500);
    return {
      id: data.work_order_id,
      tenantId: data.tenant_id,
      beneficiaryId: data.requester_person_id,
      deviceId: data.device_id,
      issueSummary: data.issue_summary,
      publicFundingInvolved: data.public_funding_involved,
      ...(data.requested_amount_krw === undefined ? {} : { requestedAmountKrw: data.requested_amount_krw }),
      ...(data.repair_station_id === undefined ? {} : { repairStationId: data.repair_station_id }),
      ...(data.repairer_firebase_uid === undefined ? {} : { repairerFirebaseUid: data.repairer_firebase_uid }),
      ...(data.scheduled_at === undefined ? {} : { scheduledAt: this.iso(data.scheduled_at) }),
      ...(data.subsidy_account_id === undefined ? {} : { subsidyAccountId: data.subsidy_account_id }),
      ...(data.billed_amount_krw === undefined ? {} : { billedAmountKrw: data.billed_amount_krw }),
      ...(Array.isArray(data.work_items) ? { workItems: data.work_items.map((item: Record<string, unknown>) => ({ categoryCode: item.category_code, actionCode: item.action_code, quantity: item.quantity, lineAmountKrw: item.line_amount_krw })) } : {}),
      ...(data.submitted_at === undefined ? {} : { submittedAt: this.iso(data.submitted_at) }),
      ...(data.subsidy_decision_id === undefined ? {} : { subsidyDecisionId: data.subsidy_decision_id }),
      status: data.status,
      revision: data.revision,
      createdByUid: data.created_by,
      updatedByUid: data.updated_by,
      createdAt: this.iso(data.created_at),
      updatedAt: this.iso(data.updated_at),
    } as RepairWorkOrder;
  }

  private decodeSummary(data: DocumentData | undefined): SubsidySummary {
    if (!data || typeof data.account_id !== 'string' || typeof data.person_id !== 'string' || typeof data.policy_version_id !== 'string') throw new DomainCommandError('CORRUPT_LEDGER_SUMMARY', 'The subsidy account is invalid.', 500);
    const amounts = [data.allocated_krw, data.adjustment_krw, data.reserved_krw, data.executed_krw, data.available_krw];
    if (!amounts.every((value) => Number.isSafeInteger(value))) throw new DomainCommandError('CORRUPT_LEDGER_SUMMARY', 'The subsidy account balance is invalid.', 500);
    return { accountId: data.account_id, personId: data.person_id, policyVersionId: data.policy_version_id, allocatedKrw: data.allocated_krw, adjustmentKrw: data.adjustment_krw, reservedKrw: data.reserved_krw, executedKrw: data.executed_krw, availableKrw: data.available_krw, reservedByWorkOrder: data.reserved_by_work_order ?? {} };
  }

  private repairData(workOrder: RepairWorkOrder): Record<string, unknown> {
    return compact({ schema_version: 1, work_order_id: workOrder.id, tenant_id: workOrder.tenantId, requester_person_id: workOrder.beneficiaryId, device_id: workOrder.deviceId, issue_summary: workOrder.issueSummary, public_funding_involved: workOrder.publicFundingInvolved, requested_amount_krw: workOrder.requestedAmountKrw, repair_station_id: workOrder.repairStationId, repairer_firebase_uid: workOrder.repairerFirebaseUid, scheduled_at: workOrder.scheduledAt ? Timestamp.fromDate(new Date(workOrder.scheduledAt)) : undefined, subsidy_account_id: workOrder.subsidyAccountId, billed_amount_krw: workOrder.billedAmountKrw, work_items: workOrder.workItems?.map((item) => ({ category_code: item.categoryCode, action_code: item.actionCode, quantity: item.quantity, line_amount_krw: item.lineAmountKrw })), submitted_at: workOrder.submittedAt ? Timestamp.fromDate(new Date(workOrder.submittedAt)) : undefined, subsidy_decision_id: workOrder.subsidyDecisionId, status: workOrder.status, revision: workOrder.revision, created_by: workOrder.createdByUid, updated_by: workOrder.updatedByUid, created_at: Timestamp.fromDate(new Date(workOrder.createdAt)), updated_at: Timestamp.fromDate(new Date(workOrder.updatedAt)), source: 'native' });
  }

  private completedRepairItemData(tenantId: string, repairId: string, item: NonNullable<RepairWorkOrder['workItems']>[number], index: number): Record<string, unknown> {
    return { schema_version: 1, repair_item_id: `item-${String(index + 1).padStart(2, '0')}`, tenant_id: tenantId, repair_id: repairId, category_code: item.categoryCode, action_code: item.actionCode, quantity: item.quantity, line_amount_krw: item.lineAmountKrw, source_quality: 'verified', created_at: this.serverTimestamp() };
  }

  private completedRepairData(workOrder: RepairWorkOrder, repairId: string): Record<string, unknown> {
    const recordedAt = Timestamp.fromDate(new Date(workOrder.updatedAt));
    return compact({
      schema_version: 1,
      repair_id: repairId,
      tenant_id: workOrder.tenantId,
      work_order_id: workOrder.id,
      device_id: workOrder.deviceId,
      service_tenant_id: workOrder.tenantId,
      repair_station_id: workOrder.repairStationId,
      repairer_membership_uid: workOrder.repairerFirebaseUid,
      occurred_at: workOrder.submittedAt ? Timestamp.fromDate(new Date(workOrder.submittedAt)) : recordedAt,
      recorded_at: recordedAt,
      repair_kind: 'corrective',
      status: 'completed',
      currency: 'KRW',
      billed_amount_krw: workOrder.billedAmountKrw,
      source_quality: 'verified',
      created_at: recordedAt,
      updated_at: recordedAt,
      source: 'domain_command',
    });
  }

  private eventData(event: DomainEvent): Record<string, unknown> {
    const payload = snakeObject(event.payload);
    return compact({ schema_version: 1, event_id: event.eventId, event_type: event.eventType, tenant_id: event.tenantId, aggregate_type: event.aggregateType, aggregate_id: event.aggregateId, aggregate_revision: event.revision, actor_uid: event.actorUid, actor_role: event.actorRole, occurred_at: Timestamp.fromDate(new Date(event.occurredAt)), received_at: this.serverTimestamp(), idempotency_key: payload.idempotency_key, payload, processing_status: 'pending', source: 'native' });
  }

  private transactionData(transaction: ReturnType<DomainCommandKernel['appendSubsidy']>['transaction']): Record<string, unknown> {
    return compact({ schema_version: 1, transaction_id: transaction.transactionId, tenant_id: transaction.tenantId, account_id: transaction.accountId, person_id: transaction.personId, policy_version_id: transaction.policyVersionId, work_order_id: transaction.workOrderId, transaction_type: transaction.transactionType, amount_krw: transaction.amountKrw, reverses_transaction_id: transaction.reversesTransactionId, reason_code: transaction.reasonCode, recorded_by: transaction.actorUid, occurred_at: Timestamp.fromDate(new Date(transaction.createdAt)), created_at: this.serverTimestamp(), source: 'native' });
  }

  private summaryData(tenantId: string, summary: SubsidySummary, actorUid: string): Record<string, unknown> {
    return { schema_version: 1, account_id: summary.accountId, tenant_id: tenantId, person_id: summary.personId, policy_version_id: summary.policyVersionId, allocated_krw: summary.allocatedKrw, adjustment_krw: summary.adjustmentKrw, reserved_krw: summary.reservedKrw, executed_krw: summary.executedKrw, available_krw: summary.availableKrw, reserved_by_work_order: summary.reservedByWorkOrder, status: 'active', updated_by: actorUid, updated_at: this.serverTimestamp(), revision: FieldValue.increment(1), source: 'system_projection' };
  }

  private idempotencyData(hash: string, result: CommandResult, actor: ActorContext): Record<string, unknown> { return { actor_uid: actor.uid, actor_app_id: actor.appId ?? null, body_hash: hash, command_type: result.commandType, result: snakeObject({ ...result }), committed_at: this.serverTimestamp() }; }
  private decodeResult(data: DocumentData): CommandResult { return { commandType: data.command_type, tenantId: data.tenant_id, resourceId: data.resource_id, eventId: data.event_id, ...(data.trip_id === undefined ? {} : { tripId: data.trip_id }), ...(data.device_id === undefined ? {} : { deviceId: data.device_id }), ...(data.installation_id === undefined ? {} : { installationId: data.installation_id }), ...(data.consent_revision_id === undefined ? {} : { consentRevisionId: data.consent_revision_id }), ...(data.client_session_id === undefined ? {} : { clientSessionId: data.client_session_id }), ...(data.revision === undefined ? {} : { revision: data.revision }), ...(data.status === undefined ? {} : { status: data.status }), ...(data.transaction_id === undefined ? {} : { transactionId: data.transaction_id }) } as CommandResult; }
  private iso(value: unknown): string { return value instanceof Timestamp ? value.toDate().toISOString() : new Date(String(value)).toISOString(); }
  private firestoreMillis(value: unknown): number | undefined { return timestampMillis(value); }
  private tenantRef(tenantId: string) { return this.db.collection('tenants').doc(tenantId); }
  private repairRef(tenantId: string, repairId: string) { return this.tenantRef(tenantId).collection('repairWorkOrders').doc(repairId); }
  private repairHistoryRef(tenantId: string, repairId: string) { return this.tenantRef(tenantId).collection('repairs').doc(repairId); }
  private eventRef(tenantId: string, eventId: string) { return this.tenantRef(tenantId).collection('domainEvents').doc(eventId); }
  private idemRef(tenantId: string, key: string) { return this.tenantRef(tenantId).collection('commandIdempotency').doc(deterministicId('key', key)); }
  private summaryRef(tenantId: string, accountId: string) { return this.tenantRef(tenantId).collection('subsidyAccounts').doc(accountId); }
  private ledgerRef(tenantId: string, accountId: string, transactionId: string) { return this.summaryRef(tenantId, accountId).collection('transactions').doc(transactionId); }
  private serverTimestamp() { return FieldValue.serverTimestamp(); }
}

function consentStateDocumentId(personId: string, purposeCode: string): string {
  return createHash('sha256').update(`${personId}\u001f${purposeCode}`).digest('hex');
}

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
}

function snakeObject(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined).map(([key, value]) => [key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`), value && typeof value === 'object' && !Array.isArray(value) ? snakeObject(value as Record<string, unknown>) : value]));
}
