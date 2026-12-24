import { exportAuditCsv, HttpError } from './api';

describe('exportAuditCsv', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('downloads with headers and reports truncation', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('a,b\n1,2', {
      status: 200,
      headers: { 'X-Truncated': 'true', 'X-Total-Count': '5000', 'Content-Disposition': 'attachment; filename="audit.csv"' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await exportAuditCsv('entity-1', { action: 'user.login' });
    expect(result.truncated).toBe(true);
    expect(result.total).toBe(5000);
    expect(result.filename).toBe('audit.csv');
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/audit-events/export.csv');
    expect(url).toContain('action=user.login');
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include');
  });
  it('throws HttpError on 403', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('forbidden', { status: 403 })));
    await expect(exportAuditCsv('entity-1', {})).rejects.toBeInstanceOf(HttpError);
    await expect(exportAuditCsv('entity-1', {})).rejects.toMatchObject({ status: 403 });
  });
});
