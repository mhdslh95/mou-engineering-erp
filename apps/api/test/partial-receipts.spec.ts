import { PurchaseOrderReceiptsService } from '../src/purchase-order-receipts/purchase-order-receipts.service';
function fakeDb(history: { purchase_order_line_id: string; received: number }[] = []) {
  const inserted: unknown[][] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: 'po1', status: 'issued' }] };
    if (sql.includes('GROUP BY rl.purchase_order_line_id')) return { rows: history };
    if (sql.includes('FROM numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO purchase_order_receipts')) return { rows: [{ id: params?.[0], legal_entity_id: 'e1', purchase_order_id: 'po1', document_number: null, received_on: '2026-12-25', notes: null, status: 'received', created_by: 'a1' }] };
    if (sql.includes('INSERT INTO purchase_order_receipt_lines')) { inserted.push(params ?? []); return { rows: [] }; }
    if (sql.includes('FROM purchase_order_lines')) return { rows: [{ id: 'l1', line_no: 1, quantity: 10 }] };
    if (sql.includes('FROM purchase_order_receipts WHERE id')) return { rows: [{ id: 'r1', legal_entity_id: 'e1', purchase_order_id: 'po1', document_number: null, received_on: '2026-12-25', notes: null, status: 'received', created_by: 'a1' }] };
    if (sql.includes('JOIN purchase_order_lines')) return { rows: [{ line_no: 1, purchase_order_line_id: 'l1', description: 'x', quantity: inserted[0]?.[5] ?? 10, unit_price: 100 }] };
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }), inserted };
}
const numbering = { ensureDefaults: jest.fn().mockResolvedValue(undefined), generate: async () => null };
const actor = { id: 'a1', role: 'manager' } as never;
describe('partial receipts', () => {
  it('partial quantity succeeds', async () => {
    const db = fakeDb();
    const svc = new PurchaseOrderReceiptsService(db as never, numbering as never);
    const receipt = await svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25', lines: [{ purchaseOrderLineId: 'l1', quantity: 4 }] }, actor);
    expect(receipt?.lines[0].quantity).toBe(4);
  });
  it('over-receipt conflicts', async () => {
    const svc = new PurchaseOrderReceiptsService(fakeDb([{ purchase_order_line_id: 'l1', received: 8 }]) as never, numbering as never);
    await expect(svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25', lines: [{ purchaseOrderLineId: 'l1', quantity: 3 }] }, actor)).rejects.toThrow(/exceeds ordered/);
  });
  it('foreign line is refused', async () => {
    const svc = new PurchaseOrderReceiptsService(fakeDb() as never, numbering as never);
    await expect(svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25', lines: [{ purchaseOrderLineId: 'other', quantity: 1 }] }, actor)).rejects.toThrow(/does not belong/);
  });
  it('without lines keeps full-receipt behavior', async () => {
    const svc = new PurchaseOrderReceiptsService(fakeDb() as never, numbering as never);
    const receipt = await svc.create({ legalEntityId: 'e1', purchaseOrderId: 'po1', receivedOn: '2026-12-25' }, actor);
    expect(receipt?.lines[0].quantity).toBe(10);
  });
});
