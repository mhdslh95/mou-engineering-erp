import { OrganizationService } from '../src/organization/organization.service';

describe('self-approval setting', () => {
  it('changes the setting and audits old and new values', async () => {
    const audits: unknown[] = [];
    const query = async (sql: string) => sql.includes('SELECT allow_self_approval')
      ? { rows: [{ allow_self_approval: false }] } : { rows: [] };
    const repo = { audit: async (...args: unknown[]) => { audits.push(args); } };
    const db = { query, transaction: async (fn: (c: { query: typeof query }) => unknown) => fn({ query }) };
    const svc = new OrganizationService(repo as never, db as never);
    const result = await svc.setSelfApproval('e1', true, { id: 'a1', role: 'admin' } as never);
    expect(result.allowSelfApproval).toBe(true);
    expect(JSON.stringify(audits)).toContain('legal_entity.self_approval_changed');
    expect(JSON.stringify(audits)).toContain('"allowSelfApproval":false');
  });
});
