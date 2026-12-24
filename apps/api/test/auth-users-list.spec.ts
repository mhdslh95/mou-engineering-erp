import { AuthService } from '../src/auth/auth.service';

describe('listUsers', () => {
  it('returns safe fields only, never hashes or TOTP secrets', async () => {
    const query = async (sql: string) => {
      expect(sql).not.toContain('password_hash');
      expect(sql).not.toContain('totp_secret');
      return { rows: [{ id: 'u1', email: 'a@b.c', actor_id: 'admin-1', totp_enabled: true, status: 'active', created_at: new Date() }] };
    };
    const svc = new AuthService({ query } as never);
    const users = await svc.listUsers('11111111-1111-4111-8111-111111111111');
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe('a@b.c');
    expect(users[0].totpEnabled).toBe(true);
    expect(JSON.stringify(users)).not.toMatch(/hash|secret/i);
  });
});
