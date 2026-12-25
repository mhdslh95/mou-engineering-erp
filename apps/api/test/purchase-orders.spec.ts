import { PurchaseOrdersService } from '../src/purchase-orders/purchase-orders.service';

const entity = '11111111-1111-4111-8111-111111111111';
const requestId = '22222222-2222-4222-8222-222222222222';
const supplierId = '33333333-3333-4333-8333-333333333333';
const actor = { id: 'actor-1', role: 'admin' };
const input = { legalEntityId: entity, purchaseRequestId: requestId, supplierPartyId: supplierId, currency: 'EGP', total: 100 };

function fakeDb(requestStatus: string, existingOrder = false) {
  const order = { id: '44444444-4444-4444-8444-444444444444', legal_entity_id: entity, document_number: null,
    purchase_request_id: requestId, supplier_party_id: supplierId, currency: 'EGP', total: 100, notes: null,
    status: 'draft', created_by: 'actor-1', version: 1, created_at: new Date(), updated_at: new Date() };
  const query = async (sql: string) => {
    if (sql.includes('FROM purchase_requests')) return { rows: [{ id: requestId, status: requestStatus, project_id: null, site_id: null }] };
    if (sql.includes('FROM purchase_orders') && sql.includes("status IN")) return { rows: existingOrder ? [{ id: order.id }] : [] };
    if (sql.includes('FROM purchase_orders')) return { rows: [order] };
    if (sql.includes('numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO purchase_orders')) return { rows: [order] };
    if (sql.includes('UPDATE purchase_orders')) return { rows: [{ ...order, status: sql.includes("'issued'") || sql.includes('$3') ? 'issued' : 'cancelled' }] };
    return { rows: [] };
  };
  return { query, transaction: async (work: (c: unknown) => Promise<unknown>) => work({ query }) };
}
const authority = (allowed: boolean) => ({ evaluate: async () => ({ allowed, level: 'level_1' }) });
const numbering = { generate: async () => null, ensureDefaults: jest.fn().mockResolvedValue(undefined) };

describe('purchase orders', () => {
  it('creates from an approved request', async () => {
    const svc = new PurchaseOrdersService(fakeDb('approved') as never, authority(true) as never, numbering as never);
    const created = await svc.create(input, actor);
    expect(created.status).toBe('draft'); expect(created.documentNumber).toBeNull();
  });
  it('rejects a non-approved request', async () => {
    const svc = new PurchaseOrdersService(fakeDb('submitted') as never, authority(true) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/approved/);
  });
  it('rejects a duplicate active order', async () => {
    const svc = new PurchaseOrdersService(fakeDb('approved', true) as never, authority(true) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/already exists/);
  });
  it('rejects totals above the authority limit', async () => {
    const svc = new PurchaseOrdersService(fakeDb('approved') as never, authority(false) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/authority limit/);
  });
});
