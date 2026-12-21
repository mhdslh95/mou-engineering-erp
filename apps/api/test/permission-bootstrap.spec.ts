import { PermissionGuard, isProductionLike, permissionBootstrapEnabled } from '../src/common/actor';

describe('permission bootstrap fail-closed', () => {
  const original = { ...process.env };
  afterEach(() => { process.env = { ...original }; });

  it('requires explicit non-production flag', () => {
    expect(permissionBootstrapEnabled({})).toBe(false);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: 'development' })).toBe(true);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: 'production' })).toBe(false);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: 'staging' })).toBe(false);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: 'prod' })).toBe(false);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: 'qa' })).toBe(false);
    expect(permissionBootstrapEnabled({ ALLOW_PERMISSION_BOOTSTRAP: 'true', NODE_ENV: undefined })).toBe(false);
  });

  it('treats only development/test as non-production-like', () => {
    expect(isProductionLike('development')).toBe(false);
    expect(isProductionLike('test')).toBe(false);
    for (const env of [undefined, '', 'prod', 'production', 'staging', 'qa']) {
      expect(isProductionLike(env)).toBe(true);
    }
  });

  it('denies a new entity with no profiles by default', async () => {
    process.env.NODE_ENV = 'test'; delete process.env.ALLOW_PERMISSION_BOOTSTRAP;
    const db = { query: async () => ({ rows: [{ profiles: 0, profile_id: null, permission_ok: false, is_admin: false }] }) };
    const guard = new PermissionGuard({ getAllAndOverride: () => 'projects.write' } as never, db as never);
    const ctx = {
      getHandler: () => null, getClass: () => null,
      switchToHttp: () => ({ getRequest: () => ({
        header: () => 'anyone',
        query: { legalEntityId: '11111111-1111-4111-8111-111111111111' },
        body: {}, params: {},
      }) }),
    } as never;
    await expect(guard.canActivate(ctx)).rejects.toThrow('Permission denied');
  });

  it('ignores malformed entity IDs instead of querying them', async () => {
    process.env.NODE_ENV = 'test'; const db = { query: async () => ({ rows: [{ profiles: 1, profile_ok: false, permission_ok: false }] }) };
    const guard = new PermissionGuard({ getAllAndOverride: () => 'projects.write' } as never, db as never);
    const ctx = {
      getHandler: () => null, getClass: () => null,
      switchToHttp: () => ({ getRequest: () => ({
        header: () => 'anyone',
        query: { legalEntityId: '------------------------------------' },
        body: {}, params: {},
      }) }),
    } as never;
    await expect(guard.canActivate(ctx)).rejects.toThrow('Permission denied');
  });
});
