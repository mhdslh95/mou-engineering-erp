import { randomUUID } from 'crypto';
import { createTestPool, wrapPool } from './support/test-db';
import { PurchaseOrderReceiptsService } from '../src/purchase-order-receipts/purchase-order-receipts.service';

describe('concurrent receipts on real Postgres', () => {
  const maybe = process.env.TEST_DATABASE_URL ? it : it.skip;
  maybe('two concurrent receipts of 6 on an order of 10: one succeeds, one is refused', async () => {
    const pool = await createTestPool();
    try {
      const entity = randomUUID(); const order = randomUUID(); const line = randomUUID();
      await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency) VALUES($1,'E1','شركة','Co','EG','EGP')`, [entity]);
      const request = randomUUID(); const supplier = randomUUID();
      await pool.query(`INSERT INTO purchase_requests(id,legal_entity_id,requested_by,description,amount,currency,status) VALUES($1,$2,'t','desc',1000,'EGP','approved')`, [request, entity]);
      await pool.query(`INSERT INTO parties(id,legal_entity_id,code,party_type,name_ar,name_en,status,created_by,updated_by) VALUES($1,$2,'SUP1','company','مورد','Supplier','active','t','t')`, [supplier, entity]);
      await pool.query(`INSERT INTO purchase_orders(id,legal_entity_id,purchase_request_id,supplier_party_id,status,total,currency,created_by) VALUES($1,$2,$3,$4,'issued',1000,'EGP','t')`, [order, entity, request, supplier]);
      await pool.query(`INSERT INTO purchase_order_lines(id,legal_entity_id,purchase_order_id,line_no,description,quantity,unit_price) VALUES($1,$2,$3,1,'x',10,100)`, [line, entity, order]);
      const svc = new PurchaseOrderReceiptsService(wrapPool(pool) as never, { ensureDefaults: async () => undefined, generate: async () => null } as never);
      const actor = { id: 't', role: 'manager' } as never;
      const input = (quantity: number) => ({ legalEntityId: entity, purchaseOrderId: order, receivedOn: '2026-12-25', lines: [{ purchaseOrderLineId: line, quantity }] });
      const results = await Promise.allSettled([svc.create(input(6), actor), svc.create(input(6), actor)]);
      const fulfilled = results.filter(r => r.status === 'fulfilled');
      const rejected = results.filter(r => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(String((rejected[0] as PromiseRejectedResult).reason)).toMatch(/exceeds ordered quantity|already fully received/);
      const received = await pool.query(
        `SELECT COALESCE(SUM(rl.quantity),0) AS received
           FROM purchase_order_receipt_lines rl
           JOIN purchase_order_receipts r ON r.id=rl.receipt_id
          WHERE r.purchase_order_id=$1 AND r.status='received'`, [order]);
      expect(Number(received.rows[0].received)).toBeLessThanOrEqual(10);
      const active = await pool.query(
        `SELECT count(*) AS active FROM purchase_order_receipts
          WHERE purchase_order_id=$1 AND status='received'`, [order]);
      expect(Number(active.rows[0].active)).toBe(1);
    } finally { await pool.end(); }
  });
});
