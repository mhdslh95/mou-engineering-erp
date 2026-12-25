import { PurchaseOrdersService } from '../src/purchase-orders/purchase-orders.service';

function fakeDb(blockers: Record<string, unknown[]>) {
  const order = { id: 'o1', legal_entity_id: 'e1', purchase_request_id: 'r1', supplier_party_id: 's1', document_number: 'PO-1', status: 'issued', total: 100, currency: 'EGP', notes: null, created_by: 't', created_at: new Date(), updated_at: new Date(), version: 1 };
  const client = { query: async (sql: string) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [order] };
    if (sql.includes('purchase_order_receipts')) return { rows: blockers.receipts ?? [] };
    if (sql.includes('FROM payments')) return { rows: blockers.payments ?? [] };
    if (sql.includes('supplier_invoices')) return { rows: blockers.invoices ?? [] };
    if (sql.includes('UPDATE purchase_orders')) return { rows: [{ ...order, status: 'cancelled' }] };
    return { rows: [] };
  } };
  return { transaction: async (fn: (c: unknown) => unknown) => fn(client), query: client.query };
}
const actor = { id: 't', role: 'manager' } as never;
describe('purchase order cancel guard', () => {
  it('refuses with active receipt', async () => {
    const svc = new PurchaseOrdersService(fakeDb({ receipts: [{ id: 'g1', document_number: 'GR-1' }] }) as never, {} as never, {} as never);
    await expect(svc.cancel('o1', 'e1', actor)).rejects.toThrow(/active goods receipt \(GR-1\)/);
  });
  it('refuses with recorded payment', async () => {
    const svc = new PurchaseOrdersService(fakeDb({ payments: [{ id: 'p1', document_number: 'PAY-1' }] }) as never, {} as never, {} as never);
    await expect(svc.cancel('o1', 'e1', actor)).rejects.toThrow(/recorded payments \(PAY-1\)/);
  });
  it('refuses with supplier invoice', async () => {
    const svc = new PurchaseOrdersService(fakeDb({ invoices: [{ id: 'i1', document_number: 'INV-1' }] }) as never, {} as never, {} as never);
    await expect(svc.cancel('o1', 'e1', actor)).rejects.toThrow(/supplier invoice \(INV-1\)/);
  });
  it('clean order cancels', async () => {
    const svc = new PurchaseOrdersService(fakeDb({}) as never, {} as never, {} as never);
    await expect(svc.cancel('o1', 'e1', actor)).resolves.toMatchObject({ status: 'cancelled' });
  });
});
