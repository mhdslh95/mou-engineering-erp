import { PurchaseOrderReceiptsService } from '../src/purchase-order-receipts/purchase-order-receipts.service';

function fakeDb(orderStatus = 'issued', activeReceipt = false) {
  const audits: string[] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: 'po1', status: orderStatus }] };
    if (sql.includes('GROUP BY rl.purchase_order_line_id')) return { rows: activeReceipt ? [{ purchase_order_line_id: 'l1', received: 10 }] : [] };
    if (sql.includes('FROM numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO purchase_order_receipts')) return { rows: [{ id: params?.[0], legal_entity_id: 'e1', purchase_order_id: 'po1', document_number: null, received_on: '2026-12-25', notes: null, status: 'received', created_by: 'a1' }] };
    if (sql.includes('FROM purchase_order_lines')) return { rows: [{ id: 'l1', line_no: 1, quantity: 10 }] };
    if (sql.includes('FROM purchase_order_receipts WHERE id')) return { rows: [{ id: 'r1', legal_entity_id: 'e1', purchase_order_id: 'po1', document_number: null, received_on: '2026-12-25', notes: null, status: 'received', created_by: 'a1' }] };
    if (sql.includes('JOIN purchase_order_lines')) return { rows: [{ line_no: 1, purchase_order_line_id: 'l1', description: 'أسمنت', quantity: 10, unit_price: 100 }] };
    if (sql.includes('INSERT INTO audit_events')) { audits.push(String(params?.[4])); return { rows: [] }; }
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }), audits };
}
const actor = { id: 'a1', role: 'manager' } as never;
describe('purchase order receipts', () => {
  it('receives an issued order copying lines and audits', async () => {
    const db = fakeDb();
    const svc = new PurchaseOrderReceiptsService(db as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    const receipt = await svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25' }, actor);
    expect(receipt?.lines[0].quantity).toBe(10);
    expect(db.audits).toContain('purchase_order.received');
  });
  it('refuses a non-issued order', async () => {
    const svc = new PurchaseOrderReceiptsService(fakeDb('draft') as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    await expect(svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25' }, actor)).rejects.toThrow(/issued/);
  });
  it('refuses a second active receipt', async () => {
    const svc = new PurchaseOrderReceiptsService(fakeDb('issued', true) as never, { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null } as never);
    await expect(svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25' }, actor)).rejects.toThrow(/already fully received/);
  });
});
