import { DomainCommandError, deterministicId, isoNow, uuidV7 } from './canonical.js';
import { DomainCommandKernel } from './kernel.js';
import type { ActorContext, AppendSubsidyTransactionCommand, CommandResult, CreateRepairRequestCommand, DomainEvent, EndTelemetryTripCommand, RegisterAppInstallationCommand, RepairWorkOrder, StartTelemetryTripCommand, SubsidySummary, TelemetryTrip, TransitionRepairRequestCommand } from './types.js';

export interface CommandStore {
  createRepair(input: { actor: ActorContext; command: CreateRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
  transitionRepair(input: { actor: ActorContext; command: TransitionRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
  appendSubsidy(input: { actor: ActorContext; command: AppendSubsidyTransactionCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
  registerAppInstallation(input: { actor: ActorContext; command: RegisterAppInstallationCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
  startTelemetryTrip(input: { actor: ActorContext; command: StartTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
  endTelemetryTrip(input: { actor: ActorContext; command: EndTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult>;
}

interface IdempotencyRecord { commandType: CommandResult['commandType']; bodyHash: string; result: CommandResult; }

export interface InMemoryTelemetryTripPrerequisites {
  tenantId: string;
  personId: string;
  deviceId: string;
  deviceAssignmentId: string;
  installationId: string;
  installationUid: string;
  appId: string;
  consentRevisionId: string;
  consentStatus?: 'granted' | 'withdrawn' | 'expired' | 'denied';
  consentStateRevisionId?: string;
  consentStateStatus?: 'granted' | 'withdrawn' | 'expired' | 'denied';
}

export class InMemoryCommandStore implements CommandStore {
  private readonly kernel = new DomainCommandKernel();
  private readonly idempotency = new Map<string, IdempotencyRecord>();
  private readonly repairs = new Map<string, RepairWorkOrder>();
  private readonly telemetryTrips = new Map<string, TelemetryTrip>();
  private readonly telemetryPrerequisites = new Map<string, InMemoryTelemetryTripPrerequisites>();
  private readonly appInstallations = new Map<string, { tenantId: string; installationId: string; uid: string; appId: string; personId: string }>();
  private readonly history: DomainEvent[] = [];
  private readonly ledger = new Map<string, { transactionId: string; workOrderId?: string; transactionType: AppendSubsidyTransactionCommand['transactionType']; amountKrw: number; reversesTransactionId?: string }>();
  private summary: SubsidySummary = { accountId: '', personId: '', policyVersionId: '', allocatedKrw: 0, adjustmentKrw: 0, reservedKrw: 0, executedKrw: 0, availableKrw: 0, reservedByWorkOrder: {} };

  async createRepair(input: { actor: ActorContext; command: CreateRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'create_repair_request' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    const mutation = this.kernel.createRepair({ actor: input.actor, command: input.command, idempotencyKey: input.idempotencyKey });
    if (this.repairs.has(mutation.workOrder.id)) throw new DomainCommandError('REPAIR_ALREADY_EXISTS', 'The idempotency key maps to an existing repair request.', 409);
    this.repairs.set(mutation.workOrder.id, mutation.workOrder);
    this.history.push(mutation.event);
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result: mutation.result });
    return mutation.result;
  }

  async transitionRepair(input: { actor: ActorContext; command: TransitionRepairRequestCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'transition_repair_request' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    const current = this.repairs.get(input.command.repairRequestId);
    if (!current || current.tenantId !== input.actor.tenantId) throw new DomainCommandError('REPAIR_NOT_FOUND', 'Repair request not found.', 404);
    const mutation = this.kernel.transitionRepair({ actor: input.actor, command: input.command, current, idempotencyKey: input.idempotencyKey });
    this.repairs.set(current.id, mutation.workOrder);
    this.history.push(mutation.event);
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result: mutation.result });
    return mutation.result;
  }

  async appendSubsidy(input: { actor: ActorContext; command: AppendSubsidyTransactionCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'append_subsidy_transaction' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    const repair = input.command.workOrderId === undefined ? undefined : this.repairs.get(input.command.workOrderId);
    if (input.command.workOrderId !== undefined && !repair) throw new DomainCommandError('REPAIR_NOT_FOUND', 'Repair request not found.', 404);
    if (repair && repair.beneficiaryId !== input.command.personId) throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The subsidy account does not belong to the repair beneficiary.', 409);
    if (!this.summary.accountId) this.summary = { ...this.summary, accountId: input.command.accountId, personId: input.command.personId, policyVersionId: input.command.policyVersionId };
    if (this.summary.accountId !== input.command.accountId || this.summary.personId !== input.command.personId || this.summary.policyVersionId !== input.command.policyVersionId) throw new DomainCommandError('SUBSIDY_ACCOUNT_MISMATCH', 'The transaction scope does not match the subsidy account.', 409);
    if (input.command.transactionType === 'reversal') {
      const original = input.command.reversesTransactionId ? this.ledger.get(input.command.reversesTransactionId) : undefined;
      if (!input.command.workOrderId || !original || original.transactionType !== 'execution' || original.amountKrw !== input.command.amountKrw || original.workOrderId !== input.command.workOrderId) throw new DomainCommandError('INVALID_REVERSAL', 'Reversal must reference the exact execution transaction.', 409);
    }
    const mutation = this.kernel.appendSubsidy({ actor: input.actor, command: input.command, currentSummary: this.summary, idempotencyKey: input.idempotencyKey });
    this.summary = mutation.summary;
    this.ledger.set(mutation.transaction.transactionId, mutation.transaction);
    this.history.push(mutation.event);
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result: mutation.result });
    return mutation.result;
  }

  async registerAppInstallation(input: { actor: ActorContext; command: RegisterAppInstallationCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'register_app_installation' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    if (!input.actor.roles.includes('beneficiary') || !input.actor.personId || !input.actor.appId) throw new DomainCommandError('ROLE_FORBIDDEN', 'Only an identified beneficiary can register an app installation.', 403);
    const key = `${input.actor.tenantId}:${input.command.installationId}`;
    const current = this.appInstallations.get(key);
    if (current && (current.uid !== input.actor.uid || current.appId !== input.actor.appId || current.personId !== input.actor.personId)) throw new DomainCommandError('APP_INSTALLATION_MISMATCH', 'The app installation is already registered to another user.', 409);
    this.appInstallations.set(key, { tenantId: input.actor.tenantId, installationId: input.command.installationId, uid: input.actor.uid, appId: input.actor.appId, personId: input.actor.personId });
    const eventId = uuidV7();
    const result: CommandResult = { commandType, tenantId: input.actor.tenantId, resourceId: input.command.installationId, eventId };
    this.history.push({ eventId, eventType: 'app_installation_registered', tenantId: input.actor.tenantId, aggregateType: 'app_installation', aggregateId: input.command.installationId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: isoNow(), payload: { installationId: input.command.installationId, appId: input.actor.appId, personId: input.actor.personId, idempotencyKey: input.idempotencyKey } });
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result });
    return result;
  }

  /** Test/demo fixture hook. Production authorization is performed by FirestoreDomainCommandStore. */
  seedTelemetryTripPrerequisites(value: InMemoryTelemetryTripPrerequisites): void {
    this.telemetryPrerequisites.set(this.telemetryKey(value.tenantId, value.personId, value.deviceId), { ...value, consentStatus: value.consentStatus ?? 'granted', consentStateStatus: value.consentStateStatus ?? 'granted' });
  }

  async startTelemetryTrip(input: { actor: ActorContext; command: StartTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'start_telemetry_trip' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    if (!input.actor.roles.includes('beneficiary') || !input.actor.personId) throw new DomainCommandError('ROLE_FORBIDDEN', 'Only an identified beneficiary can start a telemetry trip.', 403);
    const prerequisite = this.telemetryPrerequisites.get(this.telemetryKey(input.actor.tenantId, input.actor.personId, input.command.deviceId));
    if (!prerequisite || prerequisite.installationUid !== input.actor.uid || prerequisite.appId !== input.actor.appId || prerequisite.consentRevisionId !== input.command.consentRevisionId || prerequisite.consentStatus !== 'granted' || (prerequisite.consentStateRevisionId ?? prerequisite.consentRevisionId) !== input.command.consentRevisionId || (prerequisite.consentStateStatus ?? 'granted') !== 'granted') {
      throw new DomainCommandError('TELEMETRY_AUTHORIZATION_FAILED', 'The telemetry authorization snapshot is not valid.', 403);
    }
    const tripId = uuidV7();
    const startedAt = isoNow();
    const trip: TelemetryTrip = { tripId, tenantId: input.actor.tenantId, deviceId: input.command.deviceId, personId: input.actor.personId, deviceAssignmentId: prerequisite.deviceAssignmentId, installationId: input.command.installationId, clientSessionId: input.command.clientSessionId, consentRevisionId: input.command.consentRevisionId, startedAt, ingestExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), captureMode: input.command.captureMode, status: 'recording' };
    if (prerequisite.installationId !== trip.installationId) throw new DomainCommandError('TELEMETRY_AUTHORIZATION_FAILED', 'The telemetry authorization snapshot is not valid.', 403);
    this.telemetryTrips.set(tripId, trip);
    const eventId = uuidV7();
    const result: CommandResult = { commandType, tenantId: trip.tenantId, resourceId: tripId, tripId, deviceId: trip.deviceId, installationId: trip.installationId, consentRevisionId: trip.consentRevisionId, clientSessionId: trip.clientSessionId, eventId, status: trip.status };
    this.history.push({ eventId, eventType: 'telemetry_trip_started', tenantId: trip.tenantId, aggregateType: 'telemetry_trip', aggregateId: tripId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: startedAt, payload: { tripId, deviceId: trip.deviceId, personId: trip.personId, deviceAssignmentId: trip.deviceAssignmentId, installationId: trip.installationId, clientSessionId: trip.clientSessionId, consentRevisionId: trip.consentRevisionId, captureMode: trip.captureMode, idempotencyKey: input.idempotencyKey } });
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result });
    return result;
  }

  async endTelemetryTrip(input: { actor: ActorContext; command: EndTelemetryTripCommand; idempotencyKey: string; bodyHash: string }): Promise<CommandResult> {
    const commandType = 'end_telemetry_trip' as const;
    const existing = this.getIdempotency(input.actor.tenantId, input.idempotencyKey, commandType, input.bodyHash);
    if (existing) return { ...existing, idempotent: true };
    if (!input.actor.roles.includes('beneficiary') || !input.actor.personId) throw new DomainCommandError('ROLE_FORBIDDEN', 'Only an identified beneficiary can end a telemetry trip.', 403);
    const trip = this.telemetryTrips.get(input.command.tripId);
    if (!trip || trip.tenantId !== input.actor.tenantId || trip.personId !== input.actor.personId || trip.clientSessionId !== input.command.clientSessionId) throw new DomainCommandError('TELEMETRY_TRIP_NOT_FOUND', 'Telemetry trip not found.', 404);
    if (trip.status !== 'recording') throw new DomainCommandError('TELEMETRY_TRIP_NOT_RECORDING', 'Telemetry trip is not recording.', 409);
    const endedAt = isoNow();
    trip.status = 'ended';
    trip.endedAt = endedAt;
    const eventId = uuidV7();
    const result: CommandResult = { commandType, tenantId: trip.tenantId, resourceId: trip.tripId, tripId: trip.tripId, deviceId: trip.deviceId, installationId: trip.installationId, consentRevisionId: trip.consentRevisionId, clientSessionId: trip.clientSessionId, eventId, status: trip.status };
    this.history.push({ eventId, eventType: 'telemetry_trip_ended', tenantId: trip.tenantId, aggregateType: 'telemetry_trip', aggregateId: trip.tripId, actorUid: input.actor.uid, actorRole: 'beneficiary', occurredAt: endedAt, payload: { tripId: trip.tripId, clientSessionId: trip.clientSessionId, idempotencyKey: input.idempotencyKey } });
    this.idempotency.set(this.idemKey(input.actor.tenantId, input.idempotencyKey), { commandType, bodyHash: input.bodyHash, result });
    return result;
  }

  getRepair(id: string): RepairWorkOrder | undefined { return this.repairs.get(id); }
  getTelemetryTrip(id: string): TelemetryTrip | undefined { return this.telemetryTrips.get(id); }
  getEvents(): readonly DomainEvent[] { return this.history; }
  getSummary(): SubsidySummary { return this.summary; }
  getLedgerTransaction(id: string) { return this.ledger.get(id); }
  private idemKey(tenantId: string, key: string): string { return deterministicId('idem', tenantId, key); }
  private telemetryKey(tenantId: string, personId: string, deviceId: string): string { return deterministicId('telemetry', tenantId, personId, deviceId); }
  private getIdempotency(tenantId: string, key: string, commandType: CommandResult['commandType'], hash: string): CommandResult | undefined {
    const record = this.idempotency.get(this.idemKey(tenantId, key));
    if (!record) return undefined;
    if (record.commandType !== commandType || record.bodyHash !== hash) throw new DomainCommandError('IDEMPOTENCY_CONFLICT', 'The idempotency key was already used for a different command.', 409);
    return record.result;
  }
}
