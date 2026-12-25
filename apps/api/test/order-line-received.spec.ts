import { PurchaseOrdersService } from '../src/purchase-orders/purchase-orders.service';
function fakeDb(received: unknown[]) {
  return { query: async (sql: string) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: 'o1', legal_entity_id: 'e1', purchase_request_id: 'r1', supplier_party_id: 's1', document_number: 'PO-1', status: 'issued', total: 1000, currency: 'EGP', notes: null, created_by: 't', created_at: new Date(), updated_at: new Date(), version: 1 }] };
    if (sql.includes('purchase_order_receipt_lines')) return { rows: received };
    if (sql.includes('FROM purchase_order_lines')) return { rows: [{ id: 'l1', line_no: 1, catalog_item_id: null, description: 'x', unit_id: null, quantity: 10, unit_price: 100, line_total: 1000 }] };
    return { rows: [] };
  } };
}
describe('order line received quantities', () => {
  it('returns received and remaining', async () => {
    const svc = new PurchaseOrdersService(fakeDb([{ purchase_order_line_id: 'l1', received_quantity: 4 }]) as never, {} as never, {} as never);
    const out = await svc.get('o1', 'e1');
    expect(out?.lines[0]).toMatchObject({ receivedQuantity: 4, remainingQuantity: 6 });
  });
  it('no receipts means zero received', async () => {
    const svc = new PurchaseOrdersService(fakeDb([]) as never, {} as never, {} as never);
    const out = await svc.get('o1', 'e1');
    expect(out?.lines[0]).toMatchObject({ receivedQuantity: 0, remainingQuantity: 10 });
  });
});
