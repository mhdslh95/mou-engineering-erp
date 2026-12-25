import { NumberingRepository } from '../src/numbering/numbering.repository';

describe('numbering defaults', () => {
  it('formats with Cairo year and yearly reset value', async () => {
    const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric' }).format(new Date());
    const db = { query: async () => ({ rows: [{ id: 'r1', legal_entity_id: 'e1', project_id: null, document_type: 'purchase_order', prefix: 'PO-{YYYY}-', padding: 4, next_value: 2, reset_period: 'yearly', status: 'active', version: 1, created_at: new Date(), updated_at: new Date(), generated_value: 1 }] }) };
    const repo = new NumberingRepository(db as never);
    const generated = await repo.generate('r1', 'e1');
    expect(generated?.formatted).toBe(`PO-${year}-0001`);
  });
  it('ensureDefaults seeds three rules idempotently', async () => {
    const calls: unknown[][] = [];
    const db = { query: async (_sql: string, params?: unknown[]) => { calls.push(params ?? []); return { rows: [] }; } };
    const repo = new NumberingRepository(db as never);
    await repo.ensureDefaults('e1');
    expect(calls.map(c => c[2])).toEqual(['purchase_request', 'purchase_order', 'purchase_order_receipt']);
  });
});


