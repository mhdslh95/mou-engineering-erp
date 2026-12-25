import { SupplierInvoicesService } from '../src/supplier-invoices/supplier-invoices.service';

function fakeDb(received: { receipts: number; value: number }, orderStatus = 'issued') {
  const query = async (sql: string) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: 'po1', status: orderStatus, total: 1000, document_number: 'PO-1' }] };
    if (sql.includes('supplier_invoice_number=$2')) return { rows: [] };
    if (sql.includes('SUM(amount)')) return { rows: [{ total: 0 }] };
    if (sql.includes('purchase_order_receipts')) return { rows: [received] };
    if (sql.includes('numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO supplier_invoices')) return { rows: [{ id: 'inv1', legal_entity_id: 'e1', document_number: null, purchase_order_id: 'po1', supplier_invoice_number: 'S1', invoice_date: new Date(), due_date: null, amount: 500, currency: 'EGP', notes: null, status: 'draft', void_reason: null, created_by: 'a', version: 1, created_at: new Date(), updated_at: new Date() }] };
    return { rows: [] };
  };
  return { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }) };
}
const authority = { evaluate: async () => ({ allowed: true, level: 'level_1' }) };
const input = { legalEntityId: 'e1', purchaseOrderId: 'po1', supplierInvoiceNumber: 'S1', invoiceDate: '2026-12-25', amount: 500, currency: 'EGP' };
const actor = { id: 'a', role: 'manager' } as never;
describe('three-way match', () => {
  it('invoice above received value conflicts', async () => {
    const svc = new SupplierInvoicesService(fakeDb({ receipts: 1, value: 400 }) as never, authority as never, {} as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/received value 400/);
  });
  it('invoice at or below received value succeeds', async () => {
    const svc = new SupplierInvoicesService(fakeDb({ receipts: 1, value: 500 }) as never, authority as never, {} as never);
    await expect(svc.create(input, actor)).resolves.toMatchObject({ receivedValue: 500 });
  });
  it('no receipt conflicts', async () => {
    const svc = new SupplierInvoicesService(fakeDb({ receipts: 0, value: 0 }) as never, authority as never, {} as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/no goods receipt/);
  });
  it('non-issued order still conflicts', async () => {
    const svc = new SupplierInvoicesService(fakeDb({ receipts: 1, value: 500 }, 'draft') as never, authority as never, {} as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/issued/);
  });
});
