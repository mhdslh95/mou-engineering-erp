import { PaymentsService } from '../src/payments/payments.service';

const entity = '11111111-1111-4111-8111-111111111111';
const orderId = '22222222-2222-4222-8222-222222222222';
const actor = { id: 'actor-1', role: 'admin' };
const input = { legalEntityId: entity, purchaseOrderId: orderId, amount: 40, currency: 'EGP', paidOn: '2026-12-24', method: 'تحويل' };

function fakeDb(orderStatus: string, alreadyPaid = 0, paymentStatus = 'recorded') {
  const payment = { id: '33333333-3333-4333-8333-333333333333', legal_entity_id: entity, document_number: null,
    purchase_order_id: orderId, amount: 40, currency: 'EGP', paid_on: '2026-12-24', method: 'تحويل',
    reference: null, status: paymentStatus, void_reason: null, created_by: 'actor-1', version: 1,
    created_at: new Date(), updated_at: new Date() };
  const query = async (sql: string) => {
    if (sql.includes('FROM purchase_orders')) return { rows: [{ id: orderId, status: orderStatus, total: 100 }] };
    if (sql.includes('SUM(amount)')) return { rows: [{ total: alreadyPaid }] };
    if (sql.includes('numbering_rules')) return { rows: [] };
    if (sql.includes('INSERT INTO payments')) return { rows: [payment] };
    if (sql.includes('UPDATE payments')) return { rows: [{ ...payment, status: 'void' }] };
    if (sql.includes('FROM payments')) return { rows: [payment] };
    return { rows: [] };
  };
  return { query, transaction: async (work: (c: unknown) => Promise<unknown>) => work({ query }) };
}
const authority = (allowed: boolean) => ({ evaluate: async () => ({ allowed, level: 'level_1' }) });
const numbering = { generate: async () => null };

describe('payments', () => {
  it('records a payment on an issued order', async () => {
    const svc = new PaymentsService(fakeDb('issued') as never, authority(true) as never, numbering as never);
    const created = await svc.create(input, actor);
    expect(created.status).toBe('recorded');
  });
  it('rejects draft and cancelled orders', async () => {
    for (const status of ['draft', 'cancelled']) {
      const svc = new PaymentsService(fakeDb(status) as never, authority(true) as never, numbering as never);
      await expect(svc.create(input, actor)).rejects.toThrow(/issued/);
    }
  });
  it('rejects amounts above the remaining balance', async () => {
    const svc = new PaymentsService(fakeDb('issued', 80) as never, authority(true) as never, numbering as never);
    await expect(svc.create(input, actor)).rejects.toThrow(/remaining 20/);
  });
  it('rejects voiding twice', async () => {
    const svc = new PaymentsService(fakeDb('issued', 0, 'void') as never, authority(true) as never, numbering as never);
    await expect(svc.void('33333333-3333-4333-8333-333333333333', entity, 'سبب', actor)).rejects.toThrow(/already void/);
  });
});
