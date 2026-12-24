import { DocumentAccessService } from '../src/documents/document-access.service';

describe('document link presentation fields', () => {
  const service = new DocumentAccessService({} as never) as unknown as {
    mapLink: (r: Record<string, unknown>) => Record<string, unknown>;
  };
  const base = {
    id: 'l1', legal_entity_id: 'e1', document_id: 'd1', created_by: 'u1',
    created_at: new Date(), revoked_at: null, status: 'active',
  };
  it('reports remaining uses and exhausted status', () => {
    const link = service.mapLink({ ...base, expires_at: new Date(Date.now() + 86400000), max_uses: 3, uses: 3 });
    expect(link.remainingUses).toBe(0);
    expect(link.status).toBe('exhausted');
  });
  it('reports expired status and unlimited remaining as null', () => {
    const link = service.mapLink({ ...base, expires_at: new Date(Date.now() - 1000), max_uses: null, uses: 5 });
    expect(link.remainingUses).toBeNull();
    expect(link.status).toBe('expired');
  });
  it('keeps active status with remaining uses', () => {
    const link = service.mapLink({ ...base, expires_at: new Date(Date.now() + 86400000), max_uses: 5, uses: 2 });
    expect(link.remainingUses).toBe(3);
    expect(link.status).toBe('active');
  });
});
