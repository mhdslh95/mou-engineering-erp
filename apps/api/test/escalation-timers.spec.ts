import { ApprovalWorkflowService } from '../src/workflow/approval.service';

describe('lazy escalation sweep', () => {
  it('escalateDueTasks never throws when the sweep fails', async () => {
    const svc = new ApprovalWorkflowService({ query: async () => { throw new Error('db down'); } } as never);
    await expect(svc.escalateDueTasks('e1')).resolves.toBeUndefined();
  });
  it('overdue instance without escalation actor is left untouched', async () => {
    const row = { id: 'i1', legal_entity_id: 'e1', workflow_id: 'w1', document_type: 'purchase_request', document_id: null, amount: null, currency: null, status: 'running', current_sequence: 1, started_by: 'a', version: 1, created_at: new Date(), updated_at: new Date(Date.now() - 48 * 3600000), escalation_after_hours: 24, escalation_actor_id: null, step_since: new Date(Date.now() - 48 * 3600000) };
    const svc = new ApprovalWorkflowService({ query: async () => ({ rows: [row] }) } as never);
    await expect(svc.escalateOverdue(new Date(), 'e1')).resolves.toBe(0);
  });
});
