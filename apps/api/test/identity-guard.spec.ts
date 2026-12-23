import { createHash } from 'crypto';
import { PermissionGuard, type Request } from '../src/common/actor';

// Identity on every protected route: Bearer is the primary path with or
// without @RequirePermission; x-actor-id is development-only.
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

function context(req: Partial<Request> & { headers?: Record<string, string> }) {
  const full = {
    header: (name: string) => req.headers?.[name.toLowerCase()],
    query: {}, body: {}, params: {}, url: '/projects', originalUrl: '/api/v1/projects',
    ...req,
  } as Request & { headers?: Record<string, string> };
  return {
    ctx: {
      getHandler: () => ({}), getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => full }),
    } as never,
    req: full,
  };
}

function guard(permission: string | undefined, sessionRows: Record<string, unknown>[]) {
  const reflector = { getAllAndOverride: () => permission };
  const db = {
    query: jest.fn(async (sql: string, params: unknown[]) => {
      if (sql.includes('auth_sessions')) {
        return { rows: sessionRows.filter(r => r.hash === params[0]) };
      }
      // allowedGlobal / allowedForEntity: one active profile with permission.
      return { rows: [{ profiles: 1, profile_ok: true, permission_ok: true, profile_id: 'p1', delegated_ok: false, is_admin: false }] };
    }),
  };
  return new PermissionGuard(reflector as never, db as never);
}

const session = { hash: sha256('good-token'), actor_id: 'manager-1', scope: 'full' };
const enrolment = { hash: sha256('enrol-token'), actor_id: 'admin-1', scope: 'totp_enrolment' };

describe('PermissionGuard identity', () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = originalEnv; });

  it('accepts a Bearer token on a route without @RequirePermission', async () => {
    process.env.NODE_ENV = 'production';
    const { ctx, req } = context({ headers: { authorization: 'Bearer good-token' } });
    await expect(guard(undefined, [session]).canActivate(ctx)).resolves.toBe(true);
    expect(req.actor?.id).toBe('manager-1');
  });

  it('accepts a Bearer token on a permission route', async () => {
    process.env.NODE_ENV = 'production';
    const { ctx, req } = context({ headers: { authorization: 'Bearer good-token' }, query: { legalEntityId: '11111111-1111-4111-8111-111111111111' } });
    await expect(guard('projects.read', [session]).canActivate(ctx)).resolves.toBe(true);
    expect(req.actor?.id).toBe('manager-1');
  });

  it('rejects an expired or revoked Bearer token with 401', async () => {
    process.env.NODE_ENV = 'production';
    // Expired/revoked sessions return no row from the session query.
    const { ctx } = context({ headers: { authorization: 'Bearer stale-token' } });
    await expect(guard(undefined, [session]).canActivate(ctx)).rejects.toMatchObject({ status: 401 });
    const perm = context({ headers: { authorization: 'Bearer stale-token' } });
    await expect(guard('projects.read', [session]).canActivate(perm.ctx)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects unauthenticated requests outside development, with or without permission metadata', async () => {
    process.env.NODE_ENV = 'production';
    await expect(guard(undefined, []).canActivate(context({}).ctx)).rejects.toMatchObject({ status: 401 });
    await expect(guard('projects.read', []).canActivate(context({}).ctx)).rejects.toMatchObject({ status: 401 });
  });

  it('keeps x-actor-id working in development only', async () => {
    process.env.NODE_ENV = 'development';
    const { ctx, req } = context({ headers: { 'x-actor-id': 'local-manager' } });
    await expect(guard(undefined, []).canActivate(ctx)).resolves.toBe(true);
    expect(req.actor?.id).toBe('local-manager');
    process.env.NODE_ENV = 'production';
    const prod = context({ headers: { 'x-actor-id': 'local-manager' } });
    await expect(guard(undefined, []).canActivate(prod.ctx)).rejects.toMatchObject({ status: 401 });
  });

  it('confines a totp_enrolment session to enrolment and session routes', async () => {
    process.env.NODE_ENV = 'production';
    const blocked = context({ headers: { authorization: 'Bearer enrol-token' } });
    await expect(guard(undefined, [enrolment]).canActivate(blocked.ctx)).rejects.toMatchObject({ status: 403 });
    const verify = context({
      headers: { authorization: 'Bearer enrol-token' },
      url: '/auth/totp/verify', originalUrl: '/api/v1/auth/totp/verify',
    });
    await expect(guard(undefined, [enrolment]).canActivate(verify.ctx)).resolves.toBe(true);
  });

  it('leaves public auth and health routes open', async () => {
    process.env.NODE_ENV = 'production';
    for (const path of ['/api/v1/health', '/api/v1/auth/login', '/api/v1/auth/refresh']) {
      const { ctx } = context({ url: path, originalUrl: path });
      await expect(guard(undefined, []).canActivate(ctx)).resolves.toBe(true);
    }
  });
});
