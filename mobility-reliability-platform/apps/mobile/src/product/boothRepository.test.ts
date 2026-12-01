import { describe, expect, it } from 'vitest';
import { createBoothRepository } from './boothRepository';

describe('booth role links', () => {
  it.each(['', '?role=user', '?role=admin', '?role=unknown'])('defaults to beneficiary for %s', async (search) => {
    expect((await createBoothRepository(search).getSnapshot()).roleSession.role).toBe('user');
  });
  it('opens repairer immediately and still permits returning to beneficiary', async () => {
    const repository = createBoothRepository('?role=repairer');
    expect((await repository.getSnapshot()).roleSession.role).toBe('repairer');
    await repository.setRole('user');
    expect((await repository.getSnapshot()).roleSession.role).toBe('user');
  });
  it('isolates visitors and resets on a new page load', async () => {
    const first = createBoothRepository('?role=repairer');
    const second = createBoothRepository('?role=repairer');
    await first.transitionRepairJob({ repairRequestId: 'job-101', expectedRevision: 3, action: 'schedule', scheduledAt: new Date(Date.now() + 3600000).toISOString(), idempotencyKey: 'booth-test' });
    const snapshot = await second.getSnapshot();
    expect(snapshot.roleSession.role).toBe('repairer');
    expect('repairJobs' in snapshot && snapshot.repairJobs?.[0].status).toBe('assigned');
  });
});
