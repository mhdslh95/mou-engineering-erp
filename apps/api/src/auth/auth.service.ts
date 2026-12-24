import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { DatabaseService } from '../database/database.service';

type Row = Record<string, unknown>;
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const token = () => randomBytes(32).toString('base64url');
function encryptionKey() { return createHash('sha256').update(process.env.TOTP_ENCRYPTION_KEY ?? 'dev-only-change-me').digest(); }
export function encryptSecret(value: string) {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `enc:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${encrypted.toString('base64url')}`;
}
export function decryptSecret(value: string) {
  if (!value.startsWith('enc:')) return value;
  const [, iv, tag, data] = value.split(':');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}
export function passwordPolicy(password: string) {
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password))
    throw new BadRequestException('Password must be at least 12 characters with upper, lower, and digit');
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf: Buffer) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(s: string) {
  let bits = 0, value = 0; const bytes: number[] = [];
  for (const c of s.replace(/=+$/, '').toUpperCase()) { value = (value << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(bytes);
}
export function totpCode(secret: string, at = Date.now()) {
  const counter = Math.floor(at / 30000); const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const offset = digest[digest.length - 1] & 15;
  const code = ((digest[offset] & 127) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(code % 1000000).padStart(6, '0');
}
export function verifyTotp(secret: string, code: string): number | null {
  for (const step of [-1, 0, 1]) {
    const at = Date.now() + step * 30000;
    const expected = totpCode(secret, at);
    if (expected.length === code.length && timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return Math.floor(at / 30000);
  }
  return null;
}

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}
  private async audit(entity: string, actorId: string, action: string, userId: string, after: unknown) {
    await this.db.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,after_snapshot)
      VALUES($1::uuid,$2::uuid,$3::text,$4::text,$5::text,'user',$6::text,$7::jsonb)`,
      [randomUUID(), entity, actorId, 'permission:auth', action, userId, JSON.stringify(after)]);
  }
  async listUsers(legalEntityId: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT id,email,actor_id,totp_enabled,status,created_at FROM users
       WHERE legal_entity_id=$1::uuid ORDER BY created_at ASC LIMIT 500`, [legalEntityId]);
    return rows.map(u => ({ id: String(u.id), email: String(u.email), actorId: String(u.actor_id),
      totpEnabled: Boolean(u.totp_enabled), status: String(u.status),
      createdAt: u.created_at instanceof Date ? u.created_at.toISOString() : String(u.created_at) }));
  }
  async createUser(input: { legalEntityId: string; actorId: string; email: string; password: string }) {
    passwordPolicy(input.password);
    const hash = await argon2.hash(input.password, { type: argon2.argon2id });
    try {
      const { rows } = await this.db.query<Row>(
        `INSERT INTO users(id,legal_entity_id,actor_id,email,password_hash) VALUES($1,$2,$3,$4,$5) RETURNING id,legal_entity_id,actor_id,email,totp_enabled,status`,
        [randomUUID(), input.legalEntityId, input.actorId, input.email.toLowerCase(), hash]);
      const u = rows[0];
      await this.audit(input.legalEntityId, input.actorId, 'user.created', String(u.id), { email: u.email });
      return { id: String(u.id), legalEntityId: String(u.legal_entity_id), actorId: String(u.actor_id), email: String(u.email), totpEnabled: Boolean(u.totp_enabled), status: String(u.status) };
    } catch (e) {
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505') throw new ConflictException('User email or actor already exists for legal entity');
      throw e;
    }
  }
  private async isAdmin(user: Row) {
    const { rows } = await this.db.query<Row>(
      `SELECT EXISTS(SELECT 1 FROM role_assignments a JOIN roles r ON r.id=a.role_id AND r.status='active'
        JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key='roles.manage'
        WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND a.status='active') AS is_admin`,
      [user.legal_entity_id, user.actor_id]);
    return Boolean(rows[0].is_admin);
  }
  private async issueSession(user: Row, deviceId: string, deviceName?: string, scope: 'full' | 'totp_enrolment' = 'full') {
    const accessToken = token(), refreshToken = token();
    const { rows } = await this.db.query<Row>(
      `INSERT INTO auth_sessions(id,user_id,device_id,device_name,access_token_hash,refresh_token_hash,access_expires_at,refresh_expires_at,scope)
       VALUES($1,$2,$3,$4,$5,$6,now()+interval '15 minutes',now()+interval '30 days',$7) RETURNING id,device_id,access_expires_at,refresh_expires_at`,
      [randomUUID(), user.id, deviceId, deviceName ?? null, sha256(accessToken), sha256(refreshToken), scope]);
    return { sessionId: String(rows[0].id), deviceId, scope, accessToken, refreshToken, accessExpiresAt: rows[0].access_expires_at, refreshExpiresAt: rows[0].refresh_expires_at,
      user: { id: String(user.id), legalEntityId: String(user.legal_entity_id), actorId: String(user.actor_id), email: String(user.email), totpEnabled: Boolean(user.totp_enabled) } };
  }
  async login(input: { legalEntityId: string; email: string; password: string; deviceId: string; deviceName?: string; totpCode?: string; recoveryCode?: string; ip?: string }) {
    const ip = input.ip ?? 'unknown';
    const ipRows = (await this.db.query<Row>(`SELECT * FROM auth_login_attempts WHERE ip=$1`, [ip])).rows;
    if (ipRows[0]?.locked_until && new Date(String(ipRows[0].locked_until)) > new Date()) throw new UnauthorizedException('Too many login attempts; try later');
    const { rows } = await this.db.query<Row>(`SELECT * FROM users WHERE legal_entity_id=$1 AND email=$2 AND status='active'`, [input.legalEntityId, input.email.toLowerCase()]);
    const user = rows[0];
    const fail = async () => {
      await this.db.query(`INSERT INTO auth_login_attempts(ip,attempts,last_attempt_at) VALUES($1,1,now())
        ON CONFLICT(ip) DO UPDATE SET attempts=auth_login_attempts.attempts+1,last_attempt_at=now(),
        locked_until=CASE WHEN auth_login_attempts.attempts+1>=20 THEN now()+interval '15 minutes' ELSE auth_login_attempts.locked_until END`, [ip]);
      if (user) {
        await this.db.query(`UPDATE users SET failed_login_count=failed_login_count+1,
          locked_until=CASE WHEN failed_login_count+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END WHERE id=$1`, [user.id]);
        await this.audit(String(user.legal_entity_id), String(user.actor_id), 'user.login_failed', String(user.id), { ip });
      }
      throw new UnauthorizedException('Invalid credentials');
    };
    if (user?.locked_until && new Date(String(user.locked_until)) > new Date()) throw new UnauthorizedException('Account temporarily locked; try later');
    if (!user || !(await argon2.verify(String(user.password_hash), input.password))) return fail();
    const admin = await this.isAdmin(user);
    // Temporary environment switch: only the exact value 'off' waives the
    // admin TOTP enrolment requirement; unset or anything else means 'on'.
    // Users with TOTP already enabled always still need their code.
    const totpWaived = admin && !user.totp_enabled && process.env.TOTP_ADMIN_ENFORCEMENT === 'off';
    if (totpWaived) {
      await this.audit(String(user.legal_entity_id), String(user.actor_id), 'user.login_totp_waived', String(user.id), { deviceId: input.deviceId });
    }
    if (admin && !user.totp_enabled && !totpWaived) {
      const enrollment = await this.beginTotpEnrollment(String(user.id));
      const session = await this.issueSession(user, input.deviceId, input.deviceName, 'totp_enrolment');
      return { ...session, totpEnrollmentRequired: true, totpSecret: enrollment.secret, otpauthUrl: enrollment.otpauthUrl };
    }
    if (user.totp_enabled) {
      let ok = false;
      if (input.totpCode) {
        const counter = verifyTotp(decryptSecret(String(user.totp_secret)), input.totpCode);
        if (counter !== null && (user.totp_last_counter === null || counter > Number(user.totp_last_counter))) {
          await this.db.query(`UPDATE users SET totp_last_counter=$2 WHERE id=$1`, [user.id, counter]); ok = true;
        }
      } else if (input.recoveryCode) ok = await this.consumeRecoveryCode(String(user.id), input.recoveryCode);
      if (!ok) return fail();
    }
    await this.db.query(`UPDATE users SET failed_login_count=0,locked_until=NULL WHERE id=$1`, [user.id]);
    await this.db.query(`DELETE FROM auth_login_attempts WHERE ip=$1`, [ip]);
    const session = await this.issueSession(user, input.deviceId, input.deviceName);
    await this.audit(String(user.legal_entity_id), String(user.actor_id), 'user.login', String(user.id), { deviceId: input.deviceId });
    return { ...session, totpEnrollmentRequired: false };
  }
  private async consumeRecoveryCode(userId: string, code: string) {
    const { rows } = await this.db.query<Row>(`SELECT id,code_hash FROM auth_recovery_codes WHERE user_id=$1 AND used_at IS NULL`, [userId]);
    for (const r of rows) if (await argon2.verify(String(r.code_hash), code)) {
      await this.db.query(`UPDATE auth_recovery_codes SET used_at=now() WHERE id=$1`, [r.id]); return true;
    }
    return false;
  }
  async resolveAccessToken(accessToken: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT u.id,u.legal_entity_id,u.actor_id,u.email,u.totp_enabled,s.id AS session_id,s.device_id,s.scope
       FROM auth_sessions s JOIN users u ON u.id=s.user_id
       WHERE s.access_token_hash=$1 AND s.revoked_at IS NULL AND s.access_expires_at>now() AND u.status='active'`, [sha256(accessToken)]);
    if (!rows[0]) return null;
    await this.db.query(`UPDATE auth_sessions SET last_seen_at=now() WHERE id=$1`, [rows[0].session_id]);
    const r = rows[0];
    return { userId: String(r.id), legalEntityId: String(r.legal_entity_id), actorId: String(r.actor_id), email: String(r.email), totpEnabled: Boolean(r.totp_enabled), sessionId: String(r.session_id), deviceId: String(r.device_id), scope: String(r.scope ?? 'full') };
  }
  async refresh(refreshToken: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT s.*,u.legal_entity_id,u.actor_id,u.email,u.totp_enabled FROM auth_sessions s JOIN users u ON u.id=s.user_id
       WHERE s.refresh_token_hash=$1 AND s.revoked_at IS NULL AND s.refresh_expires_at>now() AND u.status='active'`, [sha256(refreshToken)]);
    if (!rows[0]) throw new UnauthorizedException('Invalid refresh token');
    await this.db.query(`UPDATE auth_sessions SET revoked_at=now() WHERE id=$1`, [rows[0].id]);
    return this.issueSession({ id: rows[0].user_id, legal_entity_id: rows[0].legal_entity_id, actor_id: rows[0].actor_id, email: rows[0].email, totp_enabled: rows[0].totp_enabled }, String(rows[0].device_id), rows[0].device_name ? String(rows[0].device_name) : undefined, (rows[0].scope as 'full' | 'totp_enrolment') ?? 'full');
  }
  async revokeByRefreshToken(refreshToken: string) {
    const { rows } = await this.db.query<Row>(
      `UPDATE auth_sessions SET revoked_at=now() WHERE refresh_token_hash=$1 AND revoked_at IS NULL RETURNING id`,
      [sha256(refreshToken)]);
    return { revoked: rows.length > 0 };
  }
  async listSessions(userId: string, currentSessionId?: string) {
    // Revoked sessions are excluded server-side: the list is "active
    // sessions", and filtering in every client would invite mistakes.
    const { rows } = await this.db.query<Row>(`SELECT id,device_id,device_name,scope,access_expires_at,refresh_expires_at,revoked_at,created_at,last_seen_at FROM auth_sessions WHERE user_id=$1 AND revoked_at IS NULL ORDER BY created_at DESC`, [userId]);
    return rows.map(r => ({ id: String(r.id), deviceId: String(r.device_id), deviceName: r.device_name ? String(r.device_name) : null, scope: String(r.scope ?? 'full'), current: currentSessionId !== undefined && String(r.id) === currentSessionId, accessExpiresAt: r.access_expires_at, refreshExpiresAt: r.refresh_expires_at, revokedAt: r.revoked_at, createdAt: r.created_at, lastSeenAt: r.last_seen_at }));
  }
  async revokeOtherSessions(userId: string, currentSessionId: string, legalEntityId: string, actorId: string) {
    const { rows } = await this.db.query<Row>(
      `UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL RETURNING id`,
      [userId, currentSessionId]);
    await this.audit(legalEntityId, actorId, 'user.sessions_revoked_others', userId, { revoked: rows.length });
    return { revoked: rows.length };
  }
  async revokeSession(userId: string, sessionId: string) {
    const { rows } = await this.db.query<Row>(`UPDATE auth_sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id`, [sessionId, userId]);
    return { revoked: rows.length > 0 };
  }
  async revokeDevice(userId: string, deviceId: string) {
    const { rows } = await this.db.query<Row>(`UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND device_id=$2 AND revoked_at IS NULL RETURNING id`, [userId, deviceId]);
    return { revoked: rows.length };
  }
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    passwordPolicy(newPassword);
    const { rows } = await this.db.query<Row>(`SELECT * FROM users WHERE id=$1 AND status='active'`, [userId]);
    if (!rows[0] || !(await argon2.verify(String(rows[0].password_hash), currentPassword))) throw new UnauthorizedException('Invalid credentials');
    if (newPassword === currentPassword) throw new BadRequestException('New password must differ from current password');
    await this.db.query(`UPDATE users SET password_hash=$2,password_changed_at=now(),updated_at=now() WHERE id=$1`, [userId, await argon2.hash(newPassword, { type: argon2.argon2id })]);
    await this.db.query(`UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [userId]);
    await this.audit(String(rows[0].legal_entity_id), String(rows[0].actor_id), 'user.password_changed', userId, {});
    return { changed: true, sessionsRevoked: true };
  }
  async forgotPassword(legalEntityId: string, email: string) {
    const recent = await this.db.query<Row>(`SELECT COUNT(*) AS total FROM auth_outbox WHERE kind='password_reset' AND recipient=$1 AND created_at>now()-interval '1 hour'`, [email.toLowerCase()]);
    if (Number(recent.rows[0].total) >= 3) return { accepted: true }; // rate-limited silently; never leak account existence
    const { rows } = await this.db.query<Row>(`SELECT id FROM users WHERE legal_entity_id=$1 AND email=$2 AND status='active'`, [legalEntityId, email.toLowerCase()]);
    if (rows[0]) {
      const resetToken = token(); const resetTokenId = randomUUID();
      await this.db.query(`INSERT INTO auth_reset_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')`, [resetTokenId, rows[0].id, sha256(resetToken)]);
      // Internal outbox only; raw token is never stored, only its id and an env-key encrypted copy for the future mailer.
      await this.db.query(`INSERT INTO auth_outbox(id,user_id,kind,recipient,payload) VALUES($1,$2,'password_reset',$3,$4)`,
        [randomUUID(), rows[0].id, email.toLowerCase(), JSON.stringify({ resetTokenId, resetTokenEncrypted: encryptSecret(resetToken) })]);
    }
    return { accepted: true };
  }
  async resetPassword(resetToken: string, newPassword: string) {
    passwordPolicy(newPassword);
    const { rows } = await this.db.query<Row>(`SELECT * FROM auth_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now()`, [sha256(resetToken)]);
    if (!rows[0]) throw new UnauthorizedException('Invalid or expired reset token');
    const userRows = (await this.db.query<Row>(`SELECT * FROM users WHERE id=$1`, [rows[0].user_id])).rows;
    if (userRows[0] && await argon2.verify(String(userRows[0].password_hash), newPassword)) throw new BadRequestException('New password must differ from current password');
    await this.db.query(`UPDATE auth_reset_tokens SET used_at=now() WHERE id=$1`, [rows[0].id]);
    await this.db.query(`UPDATE users SET password_hash=$2,password_changed_at=now(),updated_at=now() WHERE id=$1`, [rows[0].user_id, await argon2.hash(newPassword, { type: argon2.argon2id })]);
    await this.db.query(`UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [rows[0].user_id]);
    if (userRows[0]) await this.audit(String(userRows[0].legal_entity_id), String(userRows[0].actor_id), 'user.password_reset', String(rows[0].user_id), {});
    return { reset: true, sessionsRevoked: true };
  }
  async cleanupAuthTables() {
    await this.db.query(`DELETE FROM auth_login_attempts WHERE last_attempt_at<now()-interval '1 day' AND (locked_until IS NULL OR locked_until<now())`);
    await this.db.query(`DELETE FROM auth_outbox WHERE created_at<now()-interval '30 days'`);
    await this.db.query(`DELETE FROM auth_reset_tokens WHERE expires_at<now()-interval '7 days'`);
    return { cleaned: true };
  }
  private async beginTotpEnrollment(userId: string) {
    const secret = base32Encode(randomBytes(20));
    const { rows } = await this.db.query<Row>(`UPDATE users SET totp_secret=$2,updated_at=now() WHERE id=$1 AND status='active' RETURNING email`, [userId, encryptSecret(secret)]);
    if (!rows[0]) throw new UnauthorizedException('User not found');
    return { secret, otpauthUrl: `otpauth://totp/MOu:${encodeURIComponent(String(rows[0].email))}?secret=${secret}&issuer=MOu` };
  }
  async enrollTotp(userId: string, currentPassword?: string) {
    const { rows } = await this.db.query<Row>(`SELECT * FROM users WHERE id=$1 AND status='active'`, [userId]);
    if (!rows[0]) throw new UnauthorizedException('User not found');
    if (rows[0].totp_enabled) {
      if (!currentPassword || !(await argon2.verify(String(rows[0].password_hash), currentPassword)))
        throw new UnauthorizedException('Current password required to re-enroll TOTP');
      // Secret is only replaced after password verification; enabled flag stays until new code verifies.
    }
    return this.beginTotpEnrollment(userId);
  }
  async verifyTotpEnrollment(userId: string, code: string, sessionId: string) {
    const { rows } = await this.db.query<Row>(`SELECT * FROM users WHERE id=$1 AND status='active'`, [userId]);
    const counter = rows[0]?.totp_secret ? verifyTotp(decryptSecret(String(rows[0].totp_secret)), code) : null;
    if (counter === null || (rows[0].totp_last_counter !== null && rows[0].totp_last_counter !== undefined && counter <= Number(rows[0].totp_last_counter))) throw new UnauthorizedException('Invalid TOTP code');
    await this.db.query(`UPDATE users SET totp_enabled=true,totp_last_counter=$2,updated_at=now() WHERE id=$1`, [userId, counter]);
    await this.db.query(`UPDATE auth_sessions SET scope='full' WHERE id=$2 AND user_id=$1`, [userId, sessionId]);
    await this.db.query(`UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND scope='totp_enrolment' AND revoked_at IS NULL AND id<>$2`, [userId, sessionId]);
    await this.db.query(`DELETE FROM auth_recovery_codes WHERE user_id=$1`, [userId]);
    const recoveryCodes: string[] = [];
    for (let i = 0; i < 8; i++) {
      const codeValue = randomBytes(5).toString('hex');
      recoveryCodes.push(codeValue);
      await this.db.query(`INSERT INTO auth_recovery_codes(id,user_id,code_hash) VALUES($1,$2,$3)`, [randomUUID(), userId, await argon2.hash(codeValue, { type: argon2.argon2id })]);
    }
    await this.audit(String(rows[0].legal_entity_id), String(rows[0].actor_id), 'user.totp_enabled', userId, {});
    return { totpEnabled: true, recoveryCodes };
  }
}
