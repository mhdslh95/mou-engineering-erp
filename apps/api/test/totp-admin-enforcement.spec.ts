import * as argon2 from 'argon2';
import { AuthService } from '../src/auth/auth.service';

const entity = '11111111-1111-4111-8111-111111111111';
let passwordHash = '';
beforeAll(async () => { passwordHash = await argon2.hash('Correct-Horse-42'); });

function fakeDb(totpEnabled: boolean) {
  const audits: string[] = [];
  const query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('auth_login_attempts') && sql.startsWith('SELECT')) return { rows: [] };
    if (sql.includes('FROM users WHERE')) return { rows: [{ id: '22222222-2222-4222-8222-222222222222',
      legal_entity_id: entity, actor_id: 'admin-1', email: 'a@b.c', password_hash: passwordHash,
      totp_enabled: totpEnabled, totp_secret: null, totp_last_counter: null, locked_until: null }] };
    if (sql.includes('roles.manage')) return { rows: [{ is_admin: true }] };
    if (sql.includes('INSERT INTO auth_sessions')) return { rows: [{ id: '33333333-3333-4333-8333-333333333333',
      device_id: 'd1', access_expires_at: new Date(), refresh_expires_at: new Date() }] };
    if (sql.includes('audit_events')) { audits.push(String(params?.[4])); return { rows: [] }; }
    return { rows: [] };
  };
  return { db: { query }, audits };
}
const input = { legalEntityId: entity, email: 'a@b.c', password: 'Correct-Horse-42', deviceId: 'd1' };

describe('TOTP_ADMIN_ENFORCEMENT', () => {
  afterEach(() => { delete process.env.TOTP_ADMIN_ENFORCEMENT; });
  it('default (unset) requires enrolment for an admin without TOTP', async () => {
    const { db } = fakeDb(false);
    const svc = new AuthService(db as never);
    // beginTotpEnrollment touches more tables; stub it to isolate login flow
    (svc as unknown as { beginTotpEnrollment: unknown }).beginTotpEnrollment =
      async () => ({ secret: 'S', otpauthUrl: 'otpauth://x' });
    const r = await svc.login(input);
    expect(r.totpEnrollmentRequired).toBe(true);
  });
  it('off gives a full session without enrolment and audits the waiver', async () => {
    process.env.TOTP_ADMIN_ENFORCEMENT = 'off';
    const { db, audits } = fakeDb(false);
    const svc = new AuthService(db as never);
    const r = await svc.login(input);
    expect(r.totpEnrollmentRequired).toBe(false);
    expect(r.scope).toBe('full');
    expect('totpSecret' in r).toBe(false);
    expect(audits).toContain('user.login_totp_waived');
  });
  it('off never bypasses a user with TOTP already enabled', async () => {
    process.env.TOTP_ADMIN_ENFORCEMENT = 'off';
    const { db } = fakeDb(true);
    const svc = new AuthService(db as never);
    await expect(svc.login(input)).rejects.toThrow(/Invalid credentials/);
  });
});
