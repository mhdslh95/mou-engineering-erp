import { api, HttpError, isHttpError } from './api';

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
