import { PurchaseRequestsService } from '../src/purchase-requests/purchase-requests.service';

function fakeDb(status: string) {
  const audits: string[] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('UPDATE purchase_requests')) return { rows: [{ id: 'pr1', legal_entity_id: 'e1', document_number: 'PR-1', project_id: null, site_id: null, title: 't', description: null, amount: 100, currency: 'EGP', status: 'cancelled', workflow_instance_id: 'w1', created_by: 'a1', version: 2, created_at: new Date(), updated_at: new Date() }] };
    if (sql.includes('INSERT INTO audit_events')) { audits.push(String(params?.[4])); return { rows: [] }; }
    if (sql.includes('FROM purchase_requests')) return { rows: [{ id: 'pr1', legal_entity_id: 'e1', document_number: 'PR-1', project_id: null, site_id: null, title: 't', description: null, amount: 100, currency: 'EGP', status, workflow_instance_id: 'w1', created_by: 'a1', version: 1, created_at: new Date(), updated_at: new Date() }] };
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }), audits };
}
const actor = { id: 'a1', role: 'manager' } as never;
describe('withdraw submitted purchase request', () => {
  it('withdraws a submitted request and audits', async () => {
    const db = fakeDb('submitted');
    const svc = new PurchaseRequestsService(db as never, {} as never, {} as never, {} as never);
    const result = await svc.withdraw('pr1', 'e1', 'no longer needed', actor);
    expect(result.status).toBe('cancelled');
    expect(db.audits).toContain('purchase_request.withdrawn');
  });
  it.each(['draft', 'approved', 'cancelled'])('refuses withdraw on %s', async (status) => {
    const svc = new PurchaseRequestsService(fakeDb(status) as never, {} as never, {} as never, {} as never);
    await expect(svc.withdraw('pr1', 'e1', 'reason here', actor)).rejects.toThrow(/submitted/);
  });
});
