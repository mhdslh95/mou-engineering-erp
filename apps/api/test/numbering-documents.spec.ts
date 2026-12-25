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


import { createTestPool, wrapPool } from './support/test-db';
import { randomUUID } from 'crypto';

describe('numbering on real Postgres', () => {
  const maybe = process.env.TEST_DATABASE_URL ? it : it.skip;
  async function setup() {
    const pool = await createTestPool();
    const entity = randomUUID();
    await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,status,created_by,updated_by) VALUES($1,'E1','شركة','Co','active','t','t')`, [entity]);
    const repo = new NumberingRepository(wrapPool(pool) as never);
    await repo.ensureDefaults(entity);
    const { rows } = await pool.query(`SELECT id FROM numbering_rules WHERE legal_entity_id=$1 AND document_type='purchase_order'`, [entity]);
    return { pool, entity, repo, ruleId: String(rows[0].id) };
  }
  maybe('parallel generations are unique and sequential', async () => {
    const { pool, entity, repo, ruleId } = await setup();
    try {
      const results = await Promise.all(Array.from({ length: 10 }, () => repo.generate(ruleId, entity)));
      const values = results.map(r => r!.value).sort((a, b) => a - b);
      expect(values).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    } finally { await pool.end(); }
  });
  maybe('rollback does not consume a number', async () => {
    const { pool, entity, repo, ruleId } = await setup();
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      const first = await repo.generate(ruleId, entity, { query: (sql: string, params?: unknown[]) => client.query(sql, params as never[]) } as never);
      await client.query('ROLLBACK');
      client.release();
      const next = await repo.generate(ruleId, entity);
      expect(next?.value).toBe(first?.value);
    } finally { await pool.end(); }
  });
  maybe('yearly reset starts at 0001 when last_period is an older year', async () => {
    const { pool, entity, repo, ruleId } = await setup();
    try {
      await pool.query(`UPDATE numbering_rules SET last_period='2025', next_value=7 WHERE id=$1`, [ruleId]);
      const generated = await repo.generate(ruleId, entity);
      const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric' }).format(new Date());
      expect(generated?.formatted).toBe(`PO-${year}-0001`);
    } finally { await pool.end(); }
  });
});
