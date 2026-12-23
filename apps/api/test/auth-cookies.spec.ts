import { AuthController } from '../src/auth/auth.controller';
import { createCsrfToken, csrfCookieHeader, parseCookies, refreshCookieHeader, verifyCsrf } from '../src/common/cookies';

const session = {
  sessionId: 's1', deviceId: 'd1', scope: 'full', accessToken: 'access-1', refreshToken: 'refresh-secret',
  user: { id: 'u1', legalEntityId: 'e1', actorId: 'manager-1', email: 'm@example.com', totpEnabled: false },
};

function req(headers: Record<string, string> = {}) {
  return { header: (n: string) => headers[n.toLowerCase()], query: {}, body: {}, params: {} } as never;
}
function res() {
  const headers: Record<string, string[]> = {};
  return { headers, setHeader: (n: string, v: string[]) => { headers[n] = v; } };
}

describe('refresh cookie + CSRF', () => {
  it('sets HttpOnly SameSite cookie scoped to auth paths, Secure in production', () => {
    const dev = refreshCookieHeader('tok', { NODE_ENV: 'development' } as never);
    expect(dev).toContain('mou_refresh=tok');
    expect(dev).toContain('HttpOnly');
    expect(dev).toContain('SameSite=Lax');
    expect(dev).toContain('Path=/api/v1/auth');
    expect(dev).not.toContain('Secure');
    const prod = refreshCookieHeader('tok', { NODE_ENV: 'production' } as never);
    expect(prod).toContain('Secure');
  });

  it('login returns no refresh token in the body and sets both cookies', async () => {
    const controller = new AuthController({ login: jest.fn().mockResolvedValue(session) } as never);
    const r = res();
    const body = await controller.login({} as never, req(), r as never);
    expect(body).not.toHaveProperty('refreshToken');
    expect(JSON.stringify(body)).not.toContain('refresh-secret');
    const cookies = r.headers['Set-Cookie'].join('\n');
    expect(cookies).toContain('mou_refresh=refresh-secret');
    expect(cookies).toContain('HttpOnly');
    expect(cookies).toContain('mou_csrf=');
  });

  it('refresh reads the cookie, rotates via the service, and returns no refresh token', async () => {
    const refresh = jest.fn().mockResolvedValue({ ...session, sessionId: 's2', accessToken: 'access-2', refreshToken: 'refresh-2' });
    const controller = new AuthController({ refresh } as never);
    const csrf = createCsrfToken();
    const r = res();
    const body = await controller.refresh(
      req({ cookie: `mou_refresh=refresh-secret; mou_csrf=${csrf}`, 'x-csrf-token': csrf }), r as never);
    expect(refresh).toHaveBeenCalledWith('refresh-secret');
    expect(body).not.toHaveProperty('refreshToken');
    expect(r.headers['Set-Cookie'].join('\n')).toContain('mou_refresh=refresh-2');
  });

  it('rejects refresh without a cookie (401) and with bad CSRF (403)', async () => {
    const controller = new AuthController({ refresh: jest.fn() } as never);
    const csrf = createCsrfToken();
    await expect(controller.refresh(req({ cookie: `mou_csrf=${csrf}`, 'x-csrf-token': csrf }), res() as never))
      .rejects.toMatchObject({ status: 401 });
    await expect(controller.refresh(req({ cookie: 'mou_refresh=x; mou_csrf=forged.token', 'x-csrf-token': 'forged.token' }), res() as never))
      .rejects.toMatchObject({ status: 403 });
    await expect(controller.refresh(req({ cookie: `mou_refresh=x; mou_csrf=${csrf}` }), res() as never))
      .rejects.toMatchObject({ status: 403 });
  });

  it('logout revokes the session and clears both cookies', async () => {
    const revokeByRefreshToken = jest.fn().mockResolvedValue({ revoked: true });
    const controller = new AuthController({ revokeByRefreshToken } as never);
    const csrf = createCsrfToken();
    const r = res();
    await expect(controller.logout(
      req({ cookie: `mou_refresh=refresh-secret; mou_csrf=${csrf}`, 'x-csrf-token': csrf }), r as never))
      .resolves.toEqual({ revoked: true });
    expect(revokeByRefreshToken).toHaveBeenCalledWith('refresh-secret');
    const cookies = r.headers['Set-Cookie'].join('\n');
    expect(cookies).toContain('mou_refresh=;');
    expect(cookies).toContain('mou_csrf=;');
    expect(cookies).toContain('Max-Age=0');
  });

  it('csrf cookie is readable by the web app and tokens verify only when signed', () => {
    const token = createCsrfToken();
    expect(csrfCookieHeader(token)).not.toContain('HttpOnly');
    expect(() => verifyCsrf(`mou_csrf=${token}`, token)).not.toThrow();
    expect(() => verifyCsrf(`mou_csrf=${token}`, 'other')).toThrow();
    expect(parseCookies('a=1; mou_refresh=x%20y')).toEqual({ a: '1', mou_refresh: 'x y' });
  });
});
