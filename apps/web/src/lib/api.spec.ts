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
});
