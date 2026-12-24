import { ReportsService } from '../src/reports/reports.service';

describe('purchases report', () => {
  it('summarizes by currency and computes remaining', async () => {
    const query = async (sql: string) => {
      if (sql.includes('FROM purchase_orders')) return { rows: [{ id: '1', document_number: 'PO-1', supplier_party_id: 's1', status: 'issued', amount: 1000, currency: 'EGP', date: '2026-12-01' }] };
      if (sql.includes('FROM supplier_invoices')) return { rows: [{ id: '2', document_number: 'INV-1', status: 'approved', amount: 1000, currency: 'EGP', date: '2026-12-02' }] };
      return { rows: [{ id: '3', document_number: 'PAY-1', status: 'recorded', amount: 400, currency: 'EGP', date: '2026-12-03' }] };
    };
    const svc = new ReportsService({ query } as never);
    const report = await svc.purchases('e1', '2026-12-01', '2026-12-31');
    expect(report.orders.count).toBe(1);
    expect(report.remaining.byCurrency).toEqual([{ currency: 'EGP', amount: 600 }]);
  });
  it('rejects from after to with 400', async () => {
    const svc = new ReportsService({ query: async () => ({ rows: [] }) } as never);
    await expect(svc.purchases('e1', '2026-12-31', '2026-12-01')).rejects.toThrow(/from must not be after to/);
  });
});
