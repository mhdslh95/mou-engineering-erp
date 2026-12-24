import { SupplierStatementService } from '../src/parties/supplier-statement.service';

const entity = '11111111-1111-4111-8111-111111111111';
const partyId = '22222222-2222-4222-8222-222222222222';
const actor = { id: 'actor-1', role: 'admin' };

function fakeDb(financeOk = true, partyExists = true, empty = false) {
  const query = async (sql: string) => {
    if (sql.includes('FROM parties')) return { rows: partyExists ? [{ id: partyId }] : [] };
    if (sql.includes('finance_ok')) return { rows: [{ profiles: 1, finance_ok: financeOk }] };
    if (empty) return { rows: [] };
    if (sql.includes('FROM purchase_orders')) return { rows: [
      { id: 'o1', document_number: 'PO-1', total: 1000, currency: 'EGP', status: 'issued', created_at: new Date() },
      { id: 'o2', document_number: 'PO-2', total: 100, currency: 'USD', status: 'issued', created_at: new Date() }] };
    if (sql.includes('supplier_invoices')) return { rows: [
      { id: 'i1', supplier_invoice_number: 'INV-1', amount: 800, currency: 'EGP', status: 'approved', invoice_date: '2026-12-24' }] };
    if (sql.includes('FROM payments')) return { rows: [
      { id: 'p1', document_number: null, amount: 300, currency: 'EGP', status: 'recorded', paid_on: '2026-12-24' }] };
    return { rows: [] };
  };
  return { query };
}

describe('supplier statement', () => {
  it('aggregates per currency with balance', async () => {
    const svc = new SupplierStatementService(fakeDb() as never);
    const r = await svc.statement(partyId, entity, actor);
    expect(r.restricted).toBe(false);
    expect(r.totals).toHaveLength(2);
    expect(r.totals.find(t => t.currency === 'EGP')?.balance).toBe(500);
  });
  it('restricts users without finance permission', async () => {
    const svc = new SupplierStatementService(fakeDb(false) as never);
    const r = await svc.statement(partyId, entity, actor);
    expect(r.restricted).toBe(true); expect(r.orders).toEqual([]);
  });
  it('empty statement for a party with no activity', async () => {
    const svc = new SupplierStatementService(fakeDb(true, true, true) as never);
    const r = await svc.statement(partyId, entity, actor);
    expect(r.totals).toEqual([]); expect(r.payments).toEqual([]);
  });
  it('404 for a missing party', async () => {
    const svc = new SupplierStatementService(fakeDb(true, false) as never);
    await expect(svc.statement(partyId, entity, actor)).rejects.toThrow(/not found/);
  });
});
