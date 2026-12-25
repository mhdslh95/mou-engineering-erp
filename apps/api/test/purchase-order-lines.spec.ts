import { PurchaseOrdersService } from '../src/purchase-orders/purchase-orders.service';

const actor = { id: 'a1', role: 'manager' } as never;
function fakeDb(orderStatus = 'draft') {
  const lines: Record<string, unknown>[] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('FROM purchase_requests')) return { rows: [{ id: 'pr1', status: 'approved', project_id: null, site_id: null }] };
    if (sql.includes('FROM purchase_orders WHERE purchase_request_id')) return { rows: [] };
    if (sql.includes('FROM numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO purchase_orders')) return { rows: [{ id: params?.[0], legal_entity_id: 'e1', document_number: null, purchase_request_id: 'pr1', supplier_party_id: 's1', currency: 'EGP', total: params?.[6], notes: null, status: 'draft', created_by: 'a1', version: 1, created_at: new Date(), updated_at: new Date() }] };
    if (sql.includes('INSERT INTO purchase_order_lines')) { lines.push({ id: params?.[0], line_no: params?.[3], description: params?.[5], quantity: params?.[7], unit_price: params?.[8], line_total: Number(params?.[7]) * Number(params?.[8]), catalog_item_id: null, unit_id: null }); return { rows: [] }; }
    if (sql.includes('FROM purchase_order_lines')) return { rows: [...lines].sort((a, b) => Number(a.line_no) - Number(b.line_no)) };
    if (sql.includes('FROM purchase_orders WHERE id')) return { rows: [{ id: 'po1', legal_entity_id: 'e1', document_number: 'PO-1', purchase_request_id: 'pr1', supplier_party_id: 's1', currency: 'EGP', total: 0, notes: null, status: orderStatus, created_by: 'a1', version: 1, created_at: new Date(), updated_at: new Date() }] };
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }) };
}
const authority = { evaluate: async () => ({ allowed: true, level: 'level_1' }) };
describe('purchase order lines', () => {
  it('creates with lines and computes total from lines', async () => {
    const svc = new PurchaseOrdersService(fakeDb() as never, authority as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    const created = await svc.create({ legalEntityId: 'e1', purchaseRequestId: 'pr1', supplierPartyId: 's1', currency: 'EGP', total: 9999,
      lines: [{ description: 'أسمنت', quantity: 10, unitPrice: 100 }, { description: 'رمل', quantity: 2, unitPrice: 50 }] }, actor);
    expect(created.total).toBe(1100);
    expect(created.lines.map(l => l.lineNo)).toEqual([1, 2]);
  });
  it('rejects zero quantity', async () => {
    const svc = new PurchaseOrdersService(fakeDb() as never, authority as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    await expect(svc.create({ legalEntityId: 'e1', purchaseRequestId: 'pr1', supplierPartyId: 's1', currency: 'EGP', total: 0,
      lines: [{ description: 'x', quantity: 0, unitPrice: 1 }] }, actor)).rejects.toThrow(/quantity/);
  });
  it('refuses replacing lines on a non-draft order', async () => {
    const svc = new PurchaseOrdersService(fakeDb('issued') as never, authority as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    await expect(svc.replaceLines('po1', 'e1', [{ description: 'x', quantity: 1, unitPrice: 1 }], actor)).rejects.toThrow(/draft/);
  });
});
