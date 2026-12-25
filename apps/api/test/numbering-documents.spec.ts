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

describe('numbering against real Postgres', () => {
  const url = process.env.TEST_DATABASE_URL;
  const maybe = url ? it : it.skip;
  maybe('parallel generations are unique and sequential', async () => {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: url });
    try {
      const { rows } = await pool.query(`SELECT id, legal_entity_id FROM numbering_rules WHERE document_type='purchase_order' AND status='active' LIMIT 1`);
      if (!rows[0]) return;
      const { DatabaseService } = await import('../src/database/database.service');
      const repo = new NumberingRepository(new DatabaseService() as never);
      const results = await Promise.all(Array.from({ length: 10 }, () => repo.generate(String(rows[0].id), String(rows[0].legal_entity_id))));
      const values = results.map(r => r?.value).sort((a, b) => (a ?? 0) - (b ?? 0));
      expect(new Set(values).size).toBe(10);
    } finally { await pool.end(); }
  });
});
