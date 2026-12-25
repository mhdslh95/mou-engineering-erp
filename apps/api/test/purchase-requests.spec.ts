import { PurchaseRequestsService } from '../src/purchase-requests/purchase-requests.service';

const entity = '11111111-1111-4111-8111-111111111111';
const prRow = (over: Record<string, unknown> = {}) => ({
  id: '22222222-2222-4222-8222-222222222222', legal_entity_id: entity, document_number: null,
  requested_by: 'buyer-1', cost_center_id: null, project_id: null, site_id: null,
  supplier_party_id: null, description: 'أسمنت', amount: 1000, currency: 'EGP',
  required_date: null, status: 'draft', workflow_instance_id: null, version: 1,
  created_at: new Date(), updated_at: new Date(), ...over,
});

function harness(status = 'draft') {
  const audits: string[] = [];
  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('FROM purchase_requests WHERE id')) return { rows: [prRow({ status })] };
      if (sql.includes('FROM workflow_definitions')) return { rows: [{ id: '33333333-3333-4333-8333-333333333333' }] };
      if (sql.includes('FROM numbering_rules')) return { rows: [{ id: '44444444-4444-4444-8444-444444444444' }] };
      if (sql.startsWith('UPDATE purchase_requests')) {
        return { rows: [prRow({ status: sql.includes("'submitted'") ? 'submitted' : 'cancelled', document_number: params[3] ?? null, workflow_instance_id: params[2] ?? null })] };
      }
      if (sql.includes('INSERT INTO purchase_requests')) return { rows: [prRow()] };
      if (sql.includes('INSERT INTO audit_events')) { audits.push(String(params[4])); return { rows: [] }; }
      return { rows: [{ ok: 1 }] };
    }),
  };
  const db = { query: client.query, transaction: jest.fn(async (fn: (c: unknown) => unknown) => fn(client)) };
  const authority = { evaluate: jest.fn().mockResolvedValue({ level: 'level_1', allowed: true }) };
  const approvals = { start: jest.fn().mockResolvedValue({ id: '55555555-5555-4555-8555-555555555555' }) };
  const numbering = { generate: jest.fn().mockResolvedValue({ formatted: 'PR-000001' }), ensureDefaults: jest.fn().mockResolvedValue(undefined) };
  const service = new PurchaseRequestsService(db as never, authority as never, approvals as never, numbering as never);
  return { service, authority, approvals, numbering, audits };
}

const actor = { id: 'buyer-1', role: 'viewer' };

describe('purchase requests', () => {
  it('creates a draft and audits it', async () => {
    const { service, audits } = harness();
    const created = await service.create(
      { legalEntityId: entity, description: 'أسمنت', amount: 1000, currency: 'egp' }, actor);
    expect(created.status).toBe('draft');
    expect(audits).toContain('purchase_request.created');
  });

  it('submit evaluates authority, allocates a number, and starts the workflow', async () => {
    const { service, authority, approvals, numbering, audits } = harness();
    const submitted = await service.submit(prRow().id as string, entity, actor);
    expect(authority.evaluate).toHaveBeenCalledWith(actor,
      expect.objectContaining({ operation: 'purchase.request', amount: 1000 }));
    expect(numbering.generate).toHaveBeenCalled();
    expect(approvals.start).toHaveBeenCalled();
    expect(submitted.status).toBe('submitted');
    expect(submitted.documentNumber).toBe('PR-000001');
    expect(audits).toContain('purchase_request.submitted');
  });

  it('refuses to submit a cancelled or already submitted request', async () => {
    await expect(harness('cancelled').service.submit(prRow().id as string, entity, actor))
      .rejects.toMatchObject({ status: 409 });
    await expect(harness('submitted').service.submit(prRow().id as string, entity, actor))
      .rejects.toMatchObject({ status: 409 });
  });

  it('submit without authority permission is refused by the engine', async () => {
    const { service, authority } = harness();
    authority.evaluate.mockRejectedValue(Object.assign(new Error('Permission denied'), { status: 403 }));
    await expect(service.submit(prRow().id as string, entity, actor))
      .rejects.toMatchObject({ status: 403 });
  });

  it('list and get are scoped to the legal entity', async () => {
    const { service } = harness();
    await service.list(entity);
    const db = (service as unknown as { db: { query: jest.Mock } }).db;
    expect(String(db.query.mock.calls[0][0])).toContain('legal_entity_id=$1::uuid');
  });
});
