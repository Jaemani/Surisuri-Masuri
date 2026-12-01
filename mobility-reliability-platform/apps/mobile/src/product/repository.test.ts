import { describe, expect, it, vi } from 'vitest';

import { demoProductSnapshot, DemoProductRepository, FirebaseProductRepository, mobileProductEndpoints, ProductRepositoryError } from './repository';
import type { FirebaseProductRepositoryOptions, ProductHttpResponse } from './repository';
import { isBeneficiaryProductSnapshot, isRepairerProductSnapshot } from './types';

describe('DemoProductRepository', () => {
  it('returns deterministic product data without sharing mutable arrays', async () => {
    const repository = new DemoProductRepository();
    const first = await repository.getSnapshot();
    if (!isBeneficiaryProductSnapshot(first)) throw new Error('expected beneficiary snapshot');
    first.device.timeline.pop();
    first.repairJobs?.[0] && (first.repairJobs[0].customerLabel = '변경된 이름');

    const second = await repository.getSnapshot();
    if (!isBeneficiaryProductSnapshot(second)) throw new Error('expected beneficiary snapshot');
    expect(second.device.timeline).toHaveLength(3);
    expect(isBeneficiaryProductSnapshot(second) ? second.repairJobs?.[0]?.customerLabel : undefined).toBe('김정자');
    expect(second.roleSession).toEqual({ role: 'user', displayName: '김정자 님', isDemo: true });
  });

  it('applies async repair request and role commands to the snapshot', async () => {
    const repository = new DemoProductRepository();

    const request = await repository.createRepairRequest({ title: '브레이크가 뻑뻑해요' });
    expect(request.status).toBe('received');
    const current = await repository.getSnapshot();
    if (!isBeneficiaryProductSnapshot(current)) throw new Error('expected beneficiary snapshot');
    expect(current.repairRequest).toMatchObject({
      id: 'demo-request-043',
      title: '브레이크가 뻑뻑해요',
    });

    const role = await repository.setRole('repairer');
    expect(role).toMatchObject({ role: 'repairer', isDemo: true });
    expect((await repository.getSnapshot()).roleSession.role).toBe('repairer');
  });
});

describe('FirebaseProductRepository', () => {
  it('translates the deployed completed-timeline wire tone to semantic success without changing its data', async () => {
    const completed = { id: 'completed-server-repair', date: '2026.10.19', title: '수리 완료', detail: '서버 확인 기록', tone: 'teal' };
    const projection = { ...demoProductSnapshot, device: { ...demoProductSnapshot.device, timeline: [completed] } };
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(200, projection)));
    const snapshot = await repository.getSnapshot();
    if (!isBeneficiaryProductSnapshot(snapshot)) throw new Error('expected beneficiary snapshot');
    expect(snapshot.device.timeline).toEqual([{ ...completed, tone: 'success' }]);
    expect(projection.device.timeline[0].tone).toBe('teal');
  });

  it('serializes an in-flight location grant before the later user revocation', async () => {
    const calls: string[] = [];
    let acknowledgeGrant!: (response: ProductHttpResponse) => void;
    const pendingGrant = new Promise<ProductHttpResponse>((resolve) => { acknowledgeGrant = resolve; });
    const options = firebaseOptions(async (_url, init) => {
      if (init.method === 'GET') {
        calls.push('snapshot');
        return jsonResponse(200, { ...demoProductSnapshot, commandScope: { beneficiaryId: 'person-1', deviceId: 'device-1', preciseLocationConsentRevisionId: 'consent-granted' } });
      }
      const command = JSON.parse(init.body!);
      expect(Object.keys(command).sort()).toEqual(['action', 'policyVersion', 'tenantId']);
      expect(init.headers['Idempotency-Key']).toBe(command.action === 'grant' ? 'grant-key-001' : 'revoke-key-001');
      calls.push(command.action);
      return command.action === 'grant' ? pendingGrant : jsonResponse(200, { consent: { status: 'withdrawn', revisionId: 'consent-withdrawn', policyVersion: '2026-10-15' } });
    });
    options.ownerUid = 'uid-a'; const repository = new FirebaseProductRepository(options);
    expect(repository.telemetry.getOwnerUid?.()).toBe('uid-a'); expect(calls).toEqual([]);
    const grant = repository.telemetry.manageConsent!('grant', '2026-10-15', 'grant-key-001');
    const revoke = repository.telemetry.manageConsent!('revoke', '2026-10-15', 'revoke-key-001');
    await vi.waitFor(() => expect(calls).toEqual(['grant']));
    acknowledgeGrant(jsonResponse(200, { consent: { status: 'granted', revisionId: 'consent-granted', policyVersion: '2026-10-15' } }));
    await Promise.all([grant, revoke]);
    expect(calls).toEqual(['grant', 'snapshot', 'revoke']); expect(repository.telemetry.getScope()).toBeNull();
  });
  it('fails closed with NOT_CONFIGURED until providers and endpoints are configured', async () => {
    const repository = new FirebaseProductRepository();

    await expect(repository.getSnapshot()).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await expect(repository.createRepairRequest({ title: '수리 요청' })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await expect(repository.setRole('repairer')).rejects.toMatchObject({ code: 'ROLE_SWITCH_UNSUPPORTED' });
  });

  it('injects Firebase ID token and App Check token without importing Firestore', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const options = firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      return jsonResponse(200, demoProductSnapshot);
    });
    const repository = new FirebaseProductRepository(options);

    const snapshot = await repository.getSnapshot();

    expect(snapshot.roleSession.isDemo).toBe(false);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(`https://example.test${mobileProductEndpoints.snapshot}?tenantId=tenant-1`);
    expect(requests[0].init.headers.Authorization).toBe('Bearer id-token');
    expect(requests[0].init.headers['X-Firebase-AppCheck']).toBe('app-check-token');
    expect(requests[0].init.method).toBe('GET');
    expect(requests[0].init.body).toBeUndefined();
  });

  it('decodes the beneficiary projection without requiring repairer-only jobs', async () => {
    const { repairJobs: _repairJobs, ...beneficiaryProjection } = demoProductSnapshot;
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(200, beneficiaryProjection)));

    const snapshot = await repository.getSnapshot();

    expect(snapshot.roleSession).toEqual({ role: 'user', displayName: '김정자 님', isDemo: false });
    expect('repairJobs' in snapshot).toBe(false);
  });

  it('loads maintenance only on demand with the same Firebase security headers', async () => {
    const requests: Array<{ url: string; headers: Record<string, string> }> = [];
    const repository = new FirebaseProductRepository(firebaseOptions(async (url, init) => {
      requests.push({ url, headers: init.headers }); return jsonResponse(200, demoProductSnapshot);
    }));
    expect(requests).toEqual([]);
    const result = await repository.getMaintenance();
    expect(result).toEqual(demoProductSnapshot.device.maintenance);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toContain('?tenantId=tenant-1&includeMaintenance=1');
    expect(requests[0].headers.Authorization).toBe('Bearer id-token');
    expect(requests[0].headers['X-Firebase-AppCheck']).toBe('app-check-token');
  });

  it('rejects maintenance that belongs to a different device', async () => {
    const invalid = structuredClone(demoProductSnapshot);
    invalid.device.maintenance!.deviceId = 'someone-elses-device';
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(200, invalid)));
    await expect(repository.getMaintenance()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('uses only the server-authorized beneficiary and device scope for a repair command', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const { repairJobs: _repairJobs, ...beneficiaryProjection } = demoProductSnapshot;
    const projection = {
      ...beneficiaryProjection,
      commandScope: { beneficiaryId: 'server-person-42', deviceId: 'server-device-7' },
      repairRequest: null,
    };
    const options = firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      return init.method === 'GET'
        ? jsonResponse(200, requests.length === 1
          ? projection
          : { ...projection, repairRequest: { ...demoProductSnapshot.repairRequest!, id: 'server-request-1' } })
        : jsonResponse(201, { commandType: 'create_repair_request', resourceId: 'server-request-1', eventId: 'event-1', tenantId: 'tenant-1' });
    });
    delete options.beneficiaryId;
    delete options.deviceId;
    const repository = new FirebaseProductRepository(options);

    await expect(repository.createRepairRequest({ title: '수리 요청' })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await repository.getSnapshot();
    await repository.createRepairRequest({ title: '브레이크 점검' });

    const command = requests.find(({ init }) => init.method === 'POST');
    expect(command).toBeDefined();
    expect(JSON.parse(command!.init.body!)).toMatchObject({
      beneficiaryId: 'server-person-42',
      deviceId: 'server-device-7',
      issueSummary: '브레이크 점검',
    });
  });

  it('decodes the repairer projection without requiring beneficiary-only fields', async () => {
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(200, {
      roleSession: { role: 'repairer', displayName: '따뜻한바퀴 수리센터', isDemo: false },
      repairJobs: [{ id: 'job-1', revision: 3, status: 'assigned', customerLabel: '이용자 C-1042', device: { publicCode: 'MOB-1', model: '나래 모빌리티 M-22' }, issue: '브레이크 점검', scheduledAt: null, scheduleLabel: '일정 협의 필요', priority: 'today', billedAmountKrw: null, submittedAt: null, workItems: [], allowedActions: ['schedule'], subsidyAccountId: 'must-not-spread' }],
    })));

    const snapshot = await repository.getSnapshot();

    if (!isRepairerProductSnapshot(snapshot)) throw new Error('expected repairer snapshot');
    expect(snapshot.roleSession.role).toBe('repairer');
    expect(snapshot.repairJobs).toHaveLength(1);
    expect(snapshot.repairJobs[0]).not.toHaveProperty('subsidyAccountId');
    expect('device' in snapshot).toBe(false);
  });

  it('posts a narrow repairer schedule command and returns the authoritative refreshed job', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const projectedJob = { ...demoProductSnapshot.repairJobs[0], status: 'scheduled' as const, revision: 4, scheduledAt: '2026-08-20T05:00:00.000Z', scheduleLabel: '8월 20일 오후 2:00', allowedActions: ['start' as const] };
    const repository = new FirebaseProductRepository(firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      return init.method === 'POST'
        ? jsonResponse(200, { commandType: 'transition_repair_request', resourceId: projectedJob.id, revision: 4, status: 'scheduled' })
        : jsonResponse(200, { roleSession: { role: 'repairer', displayName: '따뜻한바퀴 수리센터' }, repairJobs: [projectedJob] });
    }));

    const job = await repository.transitionRepairJob({ action: 'schedule', repairRequestId: projectedJob.id, expectedRevision: 3, scheduledAt: projectedJob.scheduledAt!, idempotencyKey: 'schedule-key-1' });
    expect(job).toMatchObject({ status: 'scheduled', revision: 4 });
    expect(JSON.parse(requests[0].init.body!)).toEqual({ tenantId: 'tenant-1', repairRequestId: projectedJob.id, expectedRevision: 3, toStatus: 'scheduled', scheduledAt: projectedJob.scheduledAt });
    expect(requests[0].init.headers['Idempotency-Key']).toBe('schedule-key-1');
    expect(requests[1].init.method).toBe('GET');
  });

  it('posts multiple structured work items with a derived matching billed total', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const source = { ...demoProductSnapshot.repairJobs[0], status: 'in_progress' as const, revision: 5, allowedActions: ['submit' as const] };
    const projected = { ...source, status: 'repairer_submitted' as const, revision: 6, billedAmountKrw: 115000, allowedActions: [] };
    const repository = new FirebaseProductRepository(firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      return init.method === 'POST'
        ? jsonResponse(200, { commandType: 'transition_repair_request', resourceId: source.id, revision: 6, status: 'repairer_submitted' })
        : jsonResponse(200, { roleSession: { role: 'repairer', displayName: '따뜻한바퀴 수리센터' }, repairJobs: [projected] });
    }));
    await repository.transitionRepairJob({
      action: 'submit', repairRequestId: source.id, expectedRevision: 5, billedAmountKrw: 115000, idempotencyKey: 'submit-key-1',
      workItems: [
        { categoryCode: 'brakes', categoryLabel: '브레이크', actionCode: 'repair', actionLabel: '수리', quantity: 1, lineAmountKrw: 85000 },
        { categoryCode: 'battery', categoryLabel: '배터리', actionCode: 'replace', actionLabel: '교체', quantity: 2, lineAmountKrw: 30000 },
      ],
    });
    expect(JSON.parse(requests[0].init.body!)).toEqual({
      tenantId: 'tenant-1', repairRequestId: source.id, expectedRevision: 5, toStatus: 'repairer_submitted', billedAmountKrw: 115000,
      workItems: [
        { categoryCode: 'brakes', actionCode: 'repair', quantity: 1, lineAmountKrw: 85000 },
        { categoryCode: 'battery', actionCode: 'replace', quantity: 2, lineAmountKrw: 30000 },
      ],
    });
    expect(requests[0].init.headers['Idempotency-Key']).toBe('submit-key-1');
  });

  it('rejects a mismatched structured-item total before sending a command', async () => {
    let calls = 0;
    const repository = new FirebaseProductRepository(firebaseOptions(async () => { calls += 1; return jsonResponse(500, {}); }));
    await expect(repository.transitionRepairJob({
      action: 'submit', repairRequestId: 'job-1', expectedRevision: 5, billedAmountKrw: 85000, idempotencyKey: 'submit-key-2',
      workItems: [{ categoryCode: 'brakes', categoryLabel: '브레이크', actionCode: 'repair', actionLabel: '수리', quantity: 1, lineAmountKrw: 84000 }],
    })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(calls).toBe(0);
  });

  it('preserves revision conflicts and does not silently retry a mutation', async () => {
    let calls = 0;
    const repository = new FirebaseProductRepository(firebaseOptions(async () => {
      calls += 1;
      return jsonResponse(409, { error: { code: 'REVISION_CONFLICT', message: '최신 상태를 다시 확인해 주세요.' } });
    }));
    await expect(repository.transitionRepairJob({ action: 'start', repairRequestId: 'job-1', expectedRevision: 4, idempotencyKey: 'start-key-1' })).rejects.toMatchObject({ code: 'REVISION_CONFLICT', status: 409 });
    expect(calls).toBe(1);
  });

  it('posts a Domain Command and returns only the matching server projection', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const projected = {
      ...demoProductSnapshot,
      repairRequest: { ...demoProductSnapshot.repairRequest!, id: 'repair-created-1' },
    };
    const options = firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      return requests.length === 1
        ? jsonResponse(201, { commandType: 'create_repair_request', resourceId: 'repair-created-1', eventId: 'event-1', tenantId: 'tenant-1' })
        : jsonResponse(200, { data: projected });
    });
    const repository = new FirebaseProductRepository(options);

    const request = await repository.createRepairRequest({
      title: '브레이크가 뻑뻑해요',
      requestedAmountKrw: 45000,
      idempotencyKey: 'repair-retry-key-1',
    });
    const commandBody = JSON.parse(requests[0].init.body!);

    expect(request.id).toBe('repair-created-1');
    expect(commandBody).toEqual({
      tenantId: 'tenant-1',
      beneficiaryId: 'person-1',
      deviceId: 'device-1',
      issueSummary: '브레이크가 뻑뻑해요',
      publicFundingInvolved: true,
      requestedAmountKrw: 45000,
    });
    expect(requests[0].init.headers['Idempotency-Key']).toBe('repair-retry-key-1');
    expect(requests[1].init.method).toBe('GET');
  });

  it('does not fall back to demo data when Auth or App Check is unavailable', async () => {
    const fetcher = async () => {
      throw new Error('must not be called');
    };
    const authFailure = new FirebaseProductRepository(firebaseOptions(fetcher, {
      getIdToken: async () => null,
    }));
    await expect(authFailure.getSnapshot()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });

    const appCheckFailure = new FirebaseProductRepository(firebaseOptions(fetcher, {
      getToken: async () => null,
    }));
    await expect(appCheckFailure.getSnapshot()).rejects.toMatchObject({ code: 'APP_CHECK_REQUIRED' });
  });

  it('fails closed for a missing projection after a successful command', async () => {
    const repository = new FirebaseProductRepository(firebaseOptions(async (_url, init) => init.method === 'POST'
      ? jsonResponse(201, { commandType: 'create_repair_request', resourceId: 'repair-created-2', eventId: 'event-2', tenantId: 'tenant-1' })
      : jsonResponse(200, { ...demoProductSnapshot, repairRequest: null })));

    await expect(repository.createRepairRequest({ title: '수리 요청' })).rejects.toMatchObject({
      code: 'PROJECTION_PENDING',
    });
  });

  it('maps rejected API responses to a typed error without exposing tokens', async () => {
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(403, {
      error: { code: 'RESOURCE_FORBIDDEN', message: '권한이 없습니다.' },
    })));

    await expect(repository.getSnapshot()).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status: 403,
      message: '권한이 없습니다.',
    });
    await expect(repository.getSnapshot()).rejects.not.toThrow('id-token');
  });

  it('binds installation and trip commands to the projected device and consent scope', async () => {
    const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body?: string } }> = [];
    const projection = {
      ...demoProductSnapshot,
      commandScope: {
        beneficiaryId: 'person-1',
        deviceId: 'device-1',
        preciseLocationConsentRevisionId: 'consent-1',
      },
    };
    const repository = new FirebaseProductRepository(firebaseOptions(async (url, init) => {
      requests.push({ url, init });
      if (init.method === 'GET') return jsonResponse(200, projection);
      if (url.endsWith(mobileProductEndpoints.registerAppInstallation)) {
        return jsonResponse(201, { commandType: 'register_app_installation', resourceId: 'install-1' });
      }
      if (url.endsWith(mobileProductEndpoints.startTelemetryTrip)) {
        return jsonResponse(201, {
          commandType: 'start_telemetry_trip',
          resourceId: 'trip-1',
          tripId: 'trip-1',
          tenantId: 'tenant-1',
          deviceId: 'device-1',
          installationId: 'install-1',
          consentRevisionId: 'consent-1',
          clientSessionId: 'session-1',
        });
      }
      return jsonResponse(200, { commandType: 'end_telemetry_trip', resourceId: 'trip-1' });
    }));

    await repository.getSnapshot();
    await repository.telemetry.registerInstallation('install-1');
    const trip = await repository.telemetry.startTrip({
      clientSessionId: 'session-1',
      installationId: 'install-1',
      captureMode: 'foreground',
    });
    await repository.telemetry.endTrip({ tripId: trip.tripId, clientSessionId: trip.clientSessionId });

    expect(JSON.parse(requests[1].init.body!)).toEqual({ tenantId: 'tenant-1', installationId: 'install-1' });
    expect(requests[1].init.headers['Idempotency-Key']).toBe('install-1');
    expect(JSON.parse(requests[2].init.body!)).toEqual({
      tenantId: 'tenant-1',
      deviceId: 'device-1',
      clientSessionId: 'session-1',
      installationId: 'install-1',
      consentRevisionId: 'consent-1',
      captureMode: 'foreground',
    });
    expect(requests[2].init.headers['Idempotency-Key']).toBe('session-1');
    expect(requests[3].init.headers['Idempotency-Key']).toBe('trip-1');
  });

  it('does not start server telemetry without a current precise-location consent projection', async () => {
    const repository = new FirebaseProductRepository(firebaseOptions(async () => jsonResponse(200, {
      ...demoProductSnapshot,
      commandScope: { beneficiaryId: 'person-1', deviceId: 'device-1' },
    })));
    await repository.getSnapshot();
    expect(repository.telemetry.getScope()).toBeNull();
    await expect(repository.telemetry.startTrip({
      clientSessionId: 'session-1',
      installationId: 'install-1',
      captureMode: 'foreground',
    })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });
});

function jsonResponse(status: number, body: unknown): ProductHttpResponse {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

function firebaseOptions(
  fetch: FirebaseProductRepositoryOptions['fetch'],
  overrides: Partial<FirebaseProductRepositoryOptions['auth'] & FirebaseProductRepositoryOptions['appCheck']> = {},
): FirebaseProductRepositoryOptions {
  return {
    baseUrl: 'https://example.test',
    tenantId: 'tenant-1',
    beneficiaryId: 'person-1',
    deviceId: 'device-1',
    defaultPublicFundingInvolved: true,
    createIdempotencyKey: () => 'generated-repair-key-1',
    auth: { getIdToken: async () => 'id-token', ...(overrides as Partial<FirebaseProductRepositoryOptions['auth']>) },
    appCheck: { getToken: async () => 'app-check-token', ...(overrides as Partial<FirebaseProductRepositoryOptions['appCheck']>) },
    fetch,
  };
}
