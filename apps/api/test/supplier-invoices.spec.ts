import { SupplierInvoicesService } from '../src/supplier-invoices/supplier-invoices.service';

const entity = '11111111-1111-4111-8111-111111111111';
const orderId = '22222222-2222-4222-8222-222222222222';
const actor = { id: 'actor-1', role: 'admin' };
const input = { legalEntityId: entity, purchaseOrderId: orderId, supplierInvoiceNumber: 'INV-1',
  invoiceDate: '2026-12-24', amount: 40, currency: 'EGP' };

function fakeDb(orderStatus: string, invoiced = 0, duplicate = false, invoiceStatus = 'draft') {
  const invoice = { id: '33333333-3333-4333-8333-333333333333', legal_entity_id: entity, document_number: null,
    purchase_order_id: orderId, supplier_invoice_number: 'INV-1', invoice_date: '2026-12-24', due_date: null,
    amount: 40, currency: 'EGP', notes: null, status: invoiceStatus, void_reason: null,
    created_by: 'actor-1', version: 1, created_at: new Date(), updated_at: new Date() };
  const query = async (sql: string) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: orderId, status: orderStatus, total: 100 }] };
    if (sql.includes('supplier_invoice_number=$2')) return { rows: duplicate ? [{ id: invoice.id }] : [] };
    if (sql.includes('SUM(amount)')) return { rows: [{ total: invoiced }] };
    if (sql.includes('purchase_order_receipts')) return { rows: [{ receipts: 1, value: 100000 }] };
    if (sql.includes('numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO supplier_invoices')) return { rows: [invoice] };
    if (sql.includes('UPDATE supplier_invoices')) return { rows: [{ ...invoice, status: 'approved' }] };
    if (sql.includes('FROM supplier_invoices')) return { rows: [invoice] };
    return { rows: [] };
  };
  return { query, transaction: async (work: (c: unknown) => Promise<unknown>) => work({ query }) };
}
const authority = (allowed: boolean) => ({ evaluate: async () => ({ allowed, level: 'level_1' }) });
const numbering = { generate: async () => null };

describe('supplier invoices', () => {
  it('records an invoice on an issued order', async () => {
    const svc = new SupplierInvoicesService(fakeDb('issued') as never, authority(true) as never, numbering as never);
    expect((await svc.create(input, actor)).status).toBe('draft');
  });
  it('rejects draft and cancelled orders', async () => {
    for (const status of ['draft', 'cancelled']) {
      const svc = new SupplierInvoicesService(fakeDb(status) as never, authority(true) as never, numbering as never);
      await expect(svc.create(input, actor)).rejects.toThrow(/issued/);
    }
  });
  it('rejects amounts above the uninvoiced remaining', async () => {
    const svc = new SupplierInvoicesService(fakeDb('issued', 80) as never, authority(true) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/remaining 20/);
  });
  it('rejects duplicate supplier invoice numbers', async () => {
    const svc = new SupplierInvoicesService(fakeDb('issued', 0, true) as never, authority(true) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/already exists/);
  });
  it('rejects approving a void invoice', async () => {
    const svc = new SupplierInvoicesService(fakeDb('issued', 0, false, 'void') as never, authority(true) as never, numbering as never);
    await expect(svc.approve('33333333-3333-4333-8333-333333333333', entity, actor)).rejects.toThrow(/Cannot move/);
  });
});
