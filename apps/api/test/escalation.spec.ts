import { ApprovalWorkflowService } from '../src/workflow/approval.service';

const entity = '11111111-1111-4111-8111-111111111111';
const now = new Date('2026-12-24T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000);

function row(over: Record<string, unknown> = {}) {
  return {
    id: '22222222-2222-4222-8222-222222222222', legal_entity_id: entity,
    workflow_id: '33333333-3333-4333-8333-333333333333', document_type: 'payment', document_id: null,
    amount: 500, currency: 'EGP', status: 'running', current_sequence: 1, started_by: 'requester-1',
    version: 1, created_at: hoursAgo(72), updated_at: hoursAgo(72),
    escalation_after_hours: 24, escalation_actor_id: 'boss-1', step_since: hoursAgo(72),
    ...over,
  };
}

/** In-memory stand-in honouring the unique (instance_id, sequence) claim. */
function harness(candidates: Record<string, unknown>[]) {
  const claimed = new Set<string>();
  const notifications: unknown[][] = [];
  const audits: unknown[][] = [];
  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('INSERT INTO workflow_escalations')) {
        const key = `${params[1]}:${params[2]}`;
        if (claimed.has(key)) return { rows: [] };
        claimed.add(key);
        return { rows: [{ id: params[0] }] };
      }
      if (sql.includes('INSERT INTO notifications')) { notifications.push(params); return { rows: [] }; }
      if (sql.includes('INSERT INTO audit_events')) { audits.push(params); return { rows: [] }; }
      return { rows: [] };
    }),
  };
  const db = {
    query: jest.fn(async () => ({ rows: candidates })),
    transaction: jest.fn(async (fn: (c: unknown) => unknown) => fn(client)),
  };
  return { service: new ApprovalWorkflowService(db as never), notifications, audits };
}

describe('escalation sweep', () => {
  it('escalates an overdue request once, with notification and audit', async () => {
    const { service, notifications, audits } = harness([row()]);
    expect(await service.escalateOverdue(now)).toBe(1);
    expect(notifications).toHaveLength(1);
    expect(notifications[0][2]).toBe('boss-1');
    expect(String(notifications[0][5])).toContain('payment');
    expect(audits).toHaveLength(1);
    expect(audits[0][2]).toBe('system');
    // Second sweep: no duplicate escalation, notification, or audit.
    expect(await service.escalateOverdue(now)).toBe(0);
    expect(notifications).toHaveLength(1);
    expect(audits).toHaveLength(1);
  });

  it('leaves a request inside its window untouched', async () => {
    const { service, notifications } = harness([row({ step_since: hoursAgo(2) })]);
    expect(await service.escalateOverdue(now)).toBe(0);
    expect(notifications).toHaveLength(0);
  });

  it('only queries running steps that have escalation_after_hours', async () => {
    const { service } = harness([]);
    await service.escalateOverdue(now);
    const db = (service as unknown as { db: { query: jest.Mock } }).db;
    const sql = String(db.query.mock.calls[0][0]);
    expect(sql).toContain("i.status='running'");
    expect(sql).toContain('s.escalation_after_hours IS NOT NULL');
    expect(sql).toContain('workflow_actions');
  });

  it('logs and skips an overdue step with no escalation actor', async () => {
    const { service, notifications, audits } = harness([row({ escalation_actor_id: null })]);
    expect(await service.escalateOverdue(now)).toBe(0);
    expect(notifications).toHaveLength(0);
    expect(audits).toHaveLength(0);
  });
});
