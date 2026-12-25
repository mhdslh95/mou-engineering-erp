import { ApprovalWorkflowService } from '../src/workflow/approval.service';
import { ConfirmationGuard } from '../src/common/confirmation';

const entity = '11111111-1111-4111-8111-111111111111';
const instanceRow = {
  id: '22222222-2222-4222-8222-222222222222', legal_entity_id: entity,
  workflow_id: '33333333-3333-4333-8333-333333333333', document_type: 'payment', document_id: null,
  amount: 500, currency: 'EGP', status: 'running', current_sequence: 1, started_by: 'requester-1',
  version: 1, created_at: new Date(), updated_at: new Date(),
  step_name_ar: 'اعتماد', step_name_en: 'Approve', assignee_type: 'actor', assignee_id: 'approver-1',
};

describe('approvals inbox', () => {
  it('queries only decidable requests: assigned, in band, not own', async () => {
    const captured: { sql: string; params?: unknown[] }[] = [];
    const query = jest.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('s.escalation_after_hours')) return { rows: [] };
      captured.push({ sql, params });
      return { rows: [instanceRow] };
    });
    const service = new ApprovalWorkflowService({ query } as never);
    const items = await service.inbox(entity, { id: 'approver-1', role: 'viewer' });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ startedBy: 'requester-1', amount: 500, stepNameAr: 'اعتماد' });
    const sql = captured[0].sql;
    expect(sql).toContain("i.status='running'");
    expect(sql).toContain('i.started_by<>$2');
    expect(sql).toContain('s.min_amount');
    expect(sql).toContain('role_assignments');
    expect(captured[0].params).toEqual([entity, 'approver-1']);
  });

  function decideService(assigneeId = 'approver-1') {
    const definition = {
      id: instanceRow.workflow_id, legalEntityId: entity, code: 'PAY', nameAr: 'دفع', nameEn: 'Pay',
      documentType: 'payment', status: 'active', version: 1,
      steps: [{ id: 's1', sequence: 1, nameAr: 'اعتماد', nameEn: 'Approve', assigneeType: 'actor', assigneeId: 'approver-1', substituteActorId: null, minAmount: null, maxAmount: null, escalationAfterHours: null, escalationActorId: null }],
    };
    const client = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('FROM workflow_instances WHERE id')) return { rows: [instanceRow] };
        if (sql.includes('FROM workflow_definitions')) return { rows: [{ id: definition.id, legal_entity_id: entity, code: 'PAY', name_ar: 'دفع', name_en: 'Pay', document_type: 'payment', status: 'active', version: 1 }] };
        if (sql.includes('FROM workflow_steps')) return { rows: [{ id: 's1', sequence: 1, name_ar: 'اعتماد', name_en: 'Approve', assignee_type: 'actor', assignee_id: assigneeId, substitute_actor_id: null, min_amount: null, max_amount: null, escalation_after_hours: null, escalation_actor_id: null }] };
        if (sql.startsWith('UPDATE workflow_instances')) return { rows: [], rowCount: 1 };
        if (sql.includes('FROM workflow_actions')) return { rows: [] };
        return { rows: [] };
      }),
    };
    const db = { transaction: jest.fn(async (fn: (c: unknown) => unknown) => fn(client)), query: client.query };
    return new ApprovalWorkflowService(db as never);
  }

  it('reject without a written reason is refused', async () => {
    await expect(decideService().decide(instanceRow.id,
      { legalEntityId: entity, action: 'reject' }, { id: 'approver-1', role: 'viewer' }))
      .rejects.toMatchObject({ status: 400 });
  });

  it('requester approving their own request is a 409 separation conflict', async () => {
    // Step assigned to the requester themselves: separation still applies.
    const service = decideService('requester-1');
    await expect(service.decide(instanceRow.id,
      { legalEntityId: entity, action: 'approve' }, { id: 'requester-1', role: 'viewer' }))
      .rejects.toMatchObject({ status: 409 });
  });

  it('decision route requires confirmation (428 without headers)', async () => {
    const guard = new ConfirmationGuard(
      { getAllAndOverride: () => 'approve' } as never,
      { query: jest.fn().mockResolvedValue({ rows: [] }) } as never);
    const ctx = {
      getHandler: () => ({}), getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ header: () => undefined, params: { id: instanceRow.id }, body: {}, query: {} }) }),
    } as never;
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 428 });
  });
});
