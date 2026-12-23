import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@mou/contracts';
import { isUuid } from './legal-entity-id';
import { DELEGATED_PERMISSION_EXISTS, ROLE_PERMISSION_EXISTS } from './authority-sql';
import { DatabaseService } from '../database/database.service';
import { createHash } from 'crypto';
export interface Request {
  header(name: string): string | undefined;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  params?: Record<string, unknown>;
  actor?: Actor;
  confirmation?: { action: string; target: string; idempotencyKey: string };
  url?: string;
  originalUrl?: string;
}
export interface Actor { id: string; role: string; profileId?: string; permissionUsed?: string; }
export const PERMISSION_KEY = 'required_permission';
export const RequirePermission = (permission: PermissionKey | '__identity__') => SetMetadata(PERMISSION_KEY, permission);
export function permissionBootstrapEnabled(env = process.env): boolean {
  return env.ALLOW_PERMISSION_BOOTSTRAP === 'true' && !isProductionLike(env.NODE_ENV);
}
export function isProductionLike(...args: [env?: string | undefined]): boolean {
  const env = args.length ? args[0] : process.env.NODE_ENV;
  return !['development', 'test'].includes(env ?? '');
}
export function actorFromRequest(req: Request): Actor {
  if (req.actor) return req.actor;
  if (isProductionLike()) return { id: 'unauthenticated', role: 'viewer' };
  // Development identity assertion only: x-actor-id selects a user_profiles row.
  // Authorization never comes from a client role header; PermissionGuard derives it
  // from active role_assignments. Production must replace this assertion with a
  // verified session/SSO principal before enabling these endpoints.
  return { id: String(req.header('x-actor-id') ?? 'local-viewer'), role: 'viewer' };
}
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): Actor =>
  actorFromRequest(ctx.switchToHttp().getRequest<Request>()));

@Injectable()
export class ActorHeadersGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    if (!isProductionLike()) return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.header('x-actor-id')) {
      throw new ForbiddenException('Development identity assertion is disabled outside development');
    }
    return true;
  }
}

type Row = Record<string, unknown>;
const PUBLIC_PATHS = ['/health', '/auth/login', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password', '/auth/logout'];
function requestPath(req: Request): string {
  return String(req.originalUrl ?? req.url ?? '').split('?')[0].replace(/^\/api\/v1/, '');
}
function enrolmentAllowed(path: string): boolean {
  return path.endsWith('/auth/totp/verify') || path.endsWith('/auth/totp/enroll') || /\/auth\/sessions(\/[^/]+)?$/.test(path);
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: DatabaseService) {}
  // The registered identity (Bearer access token) is the primary path for every
  // protected route, with or without @RequirePermission. x-actor-id remains a
  // development-only assertion and is rejected outside development by
  // ActorHeadersGuard. An invalid, expired or revoked Bearer token is a 401 so
  // clients can refresh once and retry; a valid identity without the required
  // permission is a 403.
  private async resolveBearer(req: Request): Promise<{ actor: Actor; scope: string } | null> {
    const authorization = req.header('authorization') ?? '';
    if (!authorization.startsWith('Bearer ')) return null;
    const hash = createHash('sha256').update(authorization.slice(7)).digest('hex');
    const { rows } = await this.db.query<Row>(
      `SELECT u.actor_id,s.scope FROM auth_sessions s JOIN users u ON u.id=s.user_id
       WHERE s.access_token_hash=$1 AND s.revoked_at IS NULL AND s.access_expires_at>now() AND u.status='active'`, [hash]);
    if (!rows[0]) throw new UnauthorizedException('Invalid or expired access token');
    const scope = String(rows[0].scope ?? 'full');
    if (scope !== 'full' && !enrolmentAllowed(requestPath(req)))
      throw new ForbiddenException('TOTP enrolment required before full access');
    return { actor: { id: String(rows[0].actor_id), role: 'viewer' }, scope };
  }
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<PermissionKey | '__identity__'>(PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!permission) {
      if (PUBLIC_PATHS.some(path => requestPath(req).endsWith(path))) return true;
      const resolved = await this.resolveBearer(req);
      if (resolved) { req.actor = resolved.actor; return true; }
      if (!isProductionLike() && req.header('x-actor-id')) { req.actor = actorFromRequest(req); return true; }
      throw new UnauthorizedException('Authentication required');
    }
    const resolved = await this.resolveBearer(req);
    let actor: Actor;
    if (resolved) actor = resolved.actor;
    else if (!isProductionLike()) actor = actorFromRequest(req);
    else throw new UnauthorizedException('Authentication required');
    const entities = this.entities(req);
    if (!entities.length) {
      const allowed = await this.allowedGlobal(actor.id, permission);
      if (!allowed) throw new ForbiddenException(`Permission denied: ${permission}`);
      req.actor = { ...actor, permissionUsed: permission, role: `permission:${permission}` };
      return true;
    }
    for (const entity of entities) {
      const result = await this.allowedForEntity(actor.id, entity, permission, req);
      if (!result.allowed) throw new ForbiddenException(`Permission denied: ${permission}`);
      req.actor = { ...actor, profileId: result.profileId, permissionUsed: permission, role: result.profileId ? `profile:${result.profileId}` : `permission:${permission}` };
    }
    return true;
  }
  private scope(req: Request) {
    const pick = (key: string): string | null => {
      const value = req.body?.[key] ?? req.query?.[key];
      return isUuid(value) ? value : null;
    };
    return { branchId: pick('branchId'), departmentId: pick('departmentId'), projectId: pick('projectId'), siteId: pick('siteId') };
  }
  private entities(req: Request): string[] {
    const values: unknown[] = [req.query?.legalEntityId, req.body?.legalEntityId];
    const operations = req.body?.operations;
    if (Array.isArray(operations)) for (const op of operations) values.push((op as Record<string, unknown>)?.legalEntityId, ((op as Record<string, unknown>)?.payload as Record<string, unknown>)?.legalEntityId);
    return [...new Set(values.filter(isUuid))];
  }
  private async allowedGlobal(actorId: string, permission: string) {
    const { rows } = await this.db.query<Row>(`
      SELECT
        (SELECT COUNT(*) FROM user_profiles WHERE status='active') AS profiles,
        EXISTS(SELECT 1 FROM user_profiles WHERE actor_id=$1 AND status='active') AS profile_ok,
        EXISTS(
          SELECT 1 FROM user_profiles up
          JOIN role_assignments a ON a.legal_entity_id=up.legal_entity_id AND a.actor_id=up.actor_id AND a.status='active'
          JOIN roles r ON r.id=a.role_id AND r.status='active'
          JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key=$2
          WHERE up.actor_id=$1 AND up.status='active'
        ) AS permission_ok`, [actorId, permission]);
    if (Number(rows[0].profiles) === 0) return permissionBootstrapEnabled();
    return permission === '__identity__' ? Boolean(rows[0].profile_ok) : Boolean(rows[0].permission_ok);
  }
  private async allowedForEntity(actorId: string, entity: string, permission: string, req: Request) {
    const scope = this.scope(req);
    const { rows } = await this.db.query<Row>(`
      SELECT
        (SELECT COUNT(*) FROM user_profiles WHERE legal_entity_id=$1 AND status='active') AS profiles,
        (SELECT id FROM user_profiles WHERE legal_entity_id=$1 AND actor_id=$2 AND status='active') AS profile_id,
        (${ROLE_PERMISSION_EXISTS}) AS permission_ok,
        (${DELEGATED_PERMISSION_EXISTS}) AS delegated_ok,
        EXISTS(
          SELECT 1 FROM role_assignments a
          JOIN roles r ON r.id=a.role_id AND r.status='active'
          JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key='roles.manage'
          WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND a.status='active'
        ) AS is_admin`,
      [entity, actorId, permission, scope.branchId, scope.departmentId, scope.projectId, scope.siteId]);
    const row = rows[0];
    if (Number(row.profiles) === 0) return { allowed: permissionBootstrapEnabled(), profileId: undefined, isAdmin: false };
    return {
      allowed: permission === '__identity__' ? Boolean(row.profile_id) : Boolean(row.permission_ok) || Boolean(row.delegated_ok),
      profileId: row.profile_id ? String(row.profile_id) : undefined,
      isAdmin: Boolean(row.is_admin),
    };
  }
}
