import { ProjectFinancialsService } from '../src/projects/project-financials.service';

const entity = '11111111-1111-4111-8111-111111111111';
const projectId = '22222222-2222-4222-8222-222222222222';
const actor = { id: 'actor-1', role: 'admin' };

function fakeDb(financeOk = true, projectExists = true) {
  const query = async (sql: string) => {
    if (sql.includes('FROM projects')) return { rows: projectExists ? [{ id: projectId }] : [] };
    if (sql.includes('finance_ok')) return { rows: [{ profiles: 1, finance_ok: financeOk }] };
    if (sql.includes('FROM purchase_requests')) return { rows: [
      { currency: 'EGP', count: 2, amount: 3000 }, { currency: 'USD', count: 1, amount: 100 }] };
    if (sql.includes('FROM purchase_orders')) return { rows: [{ currency: 'EGP', count: 1, amount: 2000 }] };
    if (sql.includes('FROM payments')) return { rows: [{ currency: 'EGP', count: 1, amount: 500 }] };
    return { rows: [] };
  };
  return { query };
}

describe('project financials', () => {
  it('aggregates per currency and computes remaining', async () => {
    const svc = new ProjectFinancialsService(fakeDb() as never);
    const r = await svc.financials(projectId, entity, actor);
    expect(r.restricted).toBe(false);
    const egp = (r.currencies as { currency: string; remainingOnIssuedOrders: number }[]).find(c => c.currency === 'EGP');
    expect(egp?.remainingOnIssuedOrders).toBe(1500);
    expect(r.currencies).toHaveLength(2);
  });
  it('restricts users without finance permission', async () => {
    const svc = new ProjectFinancialsService(fakeDb(false) as never);
    const r = await svc.financials(projectId, entity, actor);
    expect(r.restricted).toBe(true); expect(r.currencies).toEqual([]);
  });
  it('404 for a missing project', async () => {
    const svc = new ProjectFinancialsService(fakeDb(true, false) as never);
    await expect(svc.financials(projectId, entity, actor)).rejects.toThrow(/not found/);
  });
});
