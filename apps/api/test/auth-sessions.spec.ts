import { AuthService } from '../src/auth/auth.service';

describe('account sessions', () => {
  it('lists active sessions with scope and current marker', async () => {
    const query = async (sql: string) => {
      expect(sql).toContain('revoked_at IS NULL');
      return { rows: [
        { id: 's1', device_id: 'd1', device_name: 'web', scope: 'full', revoked_at: null, created_at: new Date(), last_seen_at: null, access_expires_at: null, refresh_expires_at: null },
        { id: 's2', device_id: 'd2', device_name: null, scope: 'totp_enrolment', revoked_at: null, created_at: new Date(), last_seen_at: null, access_expires_at: null, refresh_expires_at: null },
      ] };
    };
    const svc = new AuthService({ query } as never);
    const sessions = await svc.listSessions('u1', 's1');
    expect(sessions[0].current).toBe(true);
    expect(sessions[0].scope).toBe('full');
    expect(sessions[1].current).toBe(false);
  });
  it('revokes other sessions and audits', async () => {
    const audits: string[] = [];
    const query = async (sql: string, params?: unknown[]) => {
      if (sql.includes('audit_events')) { audits.push(String(params?.[4])); return { rows: [] }; }
      expect(sql).toContain('id<>$2');
      return { rows: [{ id: 's2' }, { id: 's3' }] };
    };
    const svc = new AuthService({ query } as never);
    const result = await svc.revokeOtherSessions('u1', 's1', 'e1', 'actor-1');
    expect(result.revoked).toBe(2);
    expect(audits).toContain('user.sessions_revoked_others');
  });
});
