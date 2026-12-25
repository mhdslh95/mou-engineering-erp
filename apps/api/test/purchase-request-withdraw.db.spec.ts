import { randomUUID } from 'crypto';
import { createTestPool, wrapPool } from './support/test-db';
import { PurchaseRequestsService } from '../src/purchase-requests/purchase-requests.service';

describe('withdraw submitted purchase request on real Postgres', () => {
  const maybe = process.env.TEST_DATABASE_URL ? it : it.skip;
  async function setup(status: string) {
    const pool = await createTestPool();
    const entity = randomUUID(); const workflow = randomUUID(); const instance = randomUUID(); const request = randomUUID();
    await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,status,created_by,updated_by) VALUES($1,'E1','شركة','Co','active','t','t')`, [entity]);
    await pool.query(`INSERT INTO workflow_definitions(id,legal_entity_id,code,name_ar,name_en,document_type,created_by,updated_by) VALUES($1,$2,'PR','طلب','PR','purchase_request','t','t')`, [workflow, entity]);
    await pool.query(`INSERT INTO workflow_instances(id,legal_entity_id,workflow_id,document_type,document_id,status,started_by) VALUES($1,$2,$3,'purchase_request',$4,'running','t')`, [instance, entity, workflow, request]);
    await pool.query(`INSERT INTO purchase_requests(id,legal_entity_id,requested_by,description,amount,currency,status,workflow_instance_id) VALUES($1,$2,'t','desc',100,'EGP',$3,$4)`, [request, entity, status, instance]);
    const svc = new PurchaseRequestsService(wrapPool(pool) as never, {} as never, {} as never, {} as never);
    return { pool, entity, instance, request, svc };
  }
  maybe('withdraw cancels request and workflow instance and audits', async () => {
    const { pool, entity, instance, request, svc } = await setup('submitted');
    try {
      const result = await svc.withdraw(request, entity, 'سبب تجريبي', { id: 't', role: 'manager' } as never);
      expect(result.status).toBe('cancelled');
      const { rows } = await pool.query(`SELECT status FROM workflow_instances WHERE id=$1`, [instance]);
      expect(rows[0].status).toBe('cancelled');
      const audit = await pool.query(`SELECT action FROM audit_events WHERE entity_id=$1 AND action='purchase_request.withdrawn'`, [request]);
      expect(audit.rows).toHaveLength(1);
    } finally { await pool.end(); }
  });
  maybe('withdraw on draft conflicts', async () => {
    const { pool, entity, request, svc } = await setup('draft');
    try {
      await expect(svc.withdraw(request, entity, 'سبب تجريبي', { id: 't', role: 'manager' } as never)).rejects.toThrow(/submitted/);
    } finally { await pool.end(); }
  });
});
