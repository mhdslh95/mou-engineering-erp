import { api, authApi, exportAuditCsv, HttpError, isHttpError } from './api';
import { getAccessToken, getSession, setSession } from './auth';

describe('api error classification', () => {
  afterEach(() => vi.restoreAllMocks());

  it('turns HTTP responses into HttpError with the server message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 409,
      text: async () => JSON.stringify({ message: 'Project code already exists' }),
    }));
    await expect(api.createProject({})).rejects.toMatchObject({
      name: 'HttpError', status: 409, message: 'Project code already exists',
    });
    try { await api.createProject({}); } catch (error) { expect(isHttpError(error)).toBe(true); }
  });

  it('leaves fetch rejections as network errors, not HttpError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api.createProject({})).rejects.toBeInstanceOf(TypeError);
    try { await api.createProject({}); } catch (error) { expect(error).not.toBeInstanceOf(HttpError); }
  });

  it('sends the confirmation headers an archive needs, so the API does not answer 428', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ id: 'project-1', status: 'archived', version: 2 }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);
    await api.archiveProject('project-1', 'entity-1', 3);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers['x-confirm-action']).toBe('archive');
    expect(headers['x-confirm-target']).toBe('project-1');
    expect(headers['x-idempotency-key'].length).toBeGreaterThanOrEqual(8);
    expect(init.body).toBe(JSON.stringify({ legalEntityId: 'entity-1', expectedVersion: 3 }));
  });
});

describe('web session', () => {
  afterEach(() => { vi.restoreAllMocks(); setSession(null); sessionStorage.clear(); document.cookie = 'mou_csrf=; Max-Age=0; Path=/'; });

  const sessionBody = {
    sessionId: 's1', scope: 'full', accessToken: 'access-1',
    user: { id: 'u1', legalEntityId: 'e1', actorId: 'manager-1', email: 'm@example.com', totpEnabled: false },
  };

  it('login stores the access token in memory and sends it as Bearer, never x-actor-id', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => sessionBody, text: async () => '' })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => [], text: async () => '' });
    vi.stubGlobal('fetch', fetchMock);
    await authApi.login({ legalEntityId: 'e1', email: 'm@example.com', password: 'secret-password' });
    expect(getAccessToken()).toBe('access-1');
    expect(sessionStorage.getItem('mou-erp-session')).not.toContain('access-1');
    await api.projects('e1');
    const headers = fetchMock.mock.calls[1][1].headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer access-1');
    expect(headers['x-actor-id']).toBeUndefined();
  });

  it('refreshes once on 401 and retries the original request', async () => {
    setSession({ ...sessionBody, scope: 'full' } as never);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401, text: async () => JSON.stringify({ message: 'expired' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ...sessionBody, sessionId: 's2', accessToken: 'access-2' }), text: async () => '' })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => [{ id: 'p1' }], text: async () => '' });
    vi.stubGlobal('fetch', fetchMock);
    await expect(api.projects('e1')).resolves.toEqual([{ id: 'p1' }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getAccessToken()).toBe('access-2');
  });

  it('clears the session when refresh fails, so the app returns to login', async () => {
    setSession({ ...sessionBody, scope: 'full' } as never);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401, text: async () => JSON.stringify({ message: 'expired' }) })
      .mockResolvedValueOnce({ ok: false, status: 401, text: async () => JSON.stringify({ message: 'invalid refresh' }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(api.projects('e1')).rejects.toMatchObject({ status: 401 });
    expect(getSession()).toBeNull();
  });

  it('logout revokes the server session and clears local state', async () => {
    setSession({ ...sessionBody, scope: 'full' } as never);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ revoked: true }), text: async () => '' });
    vi.stubGlobal('fetch', fetchMock);
    await authApi.logout();
    expect(fetchMock.mock.calls[0][0]).toContain('/auth/logout');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include');
    expect(getSession()).toBeNull();
  });
});

describe('cookie session transport', () => {
  afterEach(() => { vi.restoreAllMocks(); setSession(null); sessionStorage.clear(); document.cookie = 'mou_csrf=; Max-Age=0; Path=/'; });
  it('sends credentials and the CSRF header, and stores no refresh token', async () => {
    document.cookie = 'mou_csrf=csrf-value; Path=/';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ sessionId: 's1', scope: 'full', accessToken: 'access-1', user: { id: 'u1', legalEntityId: 'e1', actorId: 'm', email: 'm@example.com', totpEnabled: false } }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);
    await authApi.login({ legalEntityId: 'e1', email: 'm@example.com', password: 'secret-password' });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.credentials).toBe('include');
    expect((init.headers as Record<string, string>)['x-csrf-token']).toBe('csrf-value');
    expect(sessionStorage.getItem('mou-erp-session')).not.toContain('refresh');
    // Only the non-credential device id may live in localStorage.
    expect(Object.keys(localStorage).filter(k => k !== 'mou-erp-device-id')).toEqual([]);
  });
});

describe('exportAuditCsv', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('downloads with headers and reports truncation', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response('a,b\n1,2', {
      status: 200,
      headers: { 'X-Truncated': 'true', 'X-Total-Count': '5000', 'Content-Disposition': 'attachment; filename="audit.csv"' },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const result = await exportAuditCsv('entity-1', { action: 'user.login' });
    expect(result.truncated).toBe(true);
    expect(result.total).toBe(5000);
    expect(result.filename).toBe('audit.csv');
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/audit-events/export.csv');
    expect(url).toContain('action=user.login');
    expect(fetchMock.mock.calls[0][1]?.credentials).toBe('include');
  });
  it('throws HttpError on 403', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('forbidden', { status: 403 }))));
    await expect(exportAuditCsv('entity-1', {})).rejects.toMatchObject({ name: 'HttpError', status: 403 });
  });
});
