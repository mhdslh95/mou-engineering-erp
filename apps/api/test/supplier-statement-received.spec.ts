import { SupplierStatementService } from '../src/parties/supplier-statement.service';
describe('supplier statement received value', () => {
  it('computes receivedValue and receivedTotal, balance unchanged', async () => {
    const db = { query: async (sql: string) => {
      if (sql.includes('FROM parties')) return { rows: [{ id: 'p1' }] };
      if (sql.includes('user_profiles')) return { rows: [{ profiles: 0, finance_ok: false }] };
      if (sql.includes('purchase_order_receipts')) return { rows: [{ purchase_order_id: 'o1', received_value: 400 }] };
      if (sql.includes('FROM purchase_orders')) return { rows: [{ id: 'o1', document_number: 'PO-1', total: 1000, currency: 'EGP', status: 'issued', created_at: new Date() }] };
      if (sql.includes('supplier_invoices')) return { rows: [{ id: 'i1', supplier_invoice_number: 'INV-1', amount: 400, currency: 'EGP', status: 'approved', invoice_date: new Date() }] };
      if (sql.includes('FROM payments')) return { rows: [{ id: 'pay1', document_number: 'PAY-1', amount: 100, currency: 'EGP', status: 'recorded', paid_on: new Date() }] };
      return { rows: [] };
    } };
    const svc = new SupplierStatementService(db as never);
    const out = await svc.statement('p1', 'e1', { id: 't', role: 'manager' } as never);
    expect(out.orders[0].receivedValue).toBe(400);
    expect(out.totals[0]).toMatchObject({ receivedTotal: 400, balance: 300 });
  });
});
