import { PurchaseRequestsService } from '../src/purchase-requests/purchase-requests.service';

function fakeDb(activeOrder: boolean) {
  const audits: string[] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('FROM purchase_orders')) return { rows: activeOrder ? [{ id: 'po1' }] : [] };
    if (sql.includes('UPDATE purchase_requests')) return { rows: [{ id: 'pr1', legal_entity_id: 'e1', document_number: 'PR-1', project_id: null, site_id: null, title: 't', description: null, amount: 100, currency: 'EGP', status: 'cancelled', workflow_instance_id: null, created_by: 'a1', version: 2, created_at: new Date(), updated_at: new Date() }] };
    if (sql.includes('INSERT INTO audit_events')) { audits.push(String(params?.[4])); return { rows: [] }; }
    if (sql.includes('FROM purchase_requests')) return { rows: [{ id: 'pr1', legal_entity_id: 'e1', document_number: 'PR-1', project_id: null, site_id: null, title: 't', description: null, amount: 100, currency: 'EGP', status: 'approved', workflow_instance_id: null, created_by: 'a1', version: 1, created_at: new Date(), updated_at: new Date() }] };
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }), audits };
}
describe('cancel approved purchase request', () => {
  it('cancels without an active order and audits cancelled_after_approval', async () => {
    const db = fakeDb(false);
    const svc = new PurchaseRequestsService(db as never, {} as never, {} as never, {} as never);
    const result = await svc.cancel('pr1', 'e1', { id: 'a1', role: 'manager' } as never, 'no longer needed');
    expect(result.status).toBe('cancelled');
    expect(db.audits).toContain('purchase_request.cancelled_after_approval');
  });
  it('refuses with an active draft order', async () => {
    const svc = new PurchaseRequestsService(fakeDb(true) as never, {} as never, {} as never, {} as never);
    await expect(svc.cancel('pr1', 'e1', { id: 'a1', role: 'manager' } as never)).rejects.toThrow(/purchase order first/);
  });
});
