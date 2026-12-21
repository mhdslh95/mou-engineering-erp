import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@mou/contracts';
import { isUuid } from './legal-entity-id';
import { DatabaseService } from '../database/database.service';
import { createHash } from 'crypto';
export interface Request {
  header(name: string): string | undefined;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  params?: Record<string, unknown>;
  actor?: Actor;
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
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: DatabaseService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<PermissionKey | '__identity__'>(PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!permission) {
      const req0 = ctx.switchToHttp().getRequest<Request>();
      const auth0 = req0.header('authorization') ?? '';
      if (auth0.startsWith('Bearer ')) {
        const hash0 = createHash('sha256').update(auth0.slice(7)).digest('hex');
        const { rows: scopeRows } = await this.db.query<Row>(`SELECT scope FROM auth_sessions WHERE access_token_hash=$1 AND revoked_at IS NULL AND access_expires_at>now()`, [hash0]);
        const url0 = String(req0.originalUrl ?? req0.url ?? '').split('?')[0];
        const allowEnrolment0 = url0.endsWith('/auth/totp/verify') || /\/auth\/sessions(\/[^/]+)?$/.test(url0);
        if (scopeRows[0] && scopeRows[0].scope !== 'full' && !allowEnrolment0)
          throw new ForbiddenException('TOTP enrolment required before full access');
      }
      return true;
    }
    const req = ctx.switchToHttp().getRequest<Request>();
    let actor = actorFromRequest(req);
    const authorization = req.header('authorization') ?? '';
    if (authorization.startsWith('Bearer ')) {
      const hash = createHash('sha256').update(authorization.slice(7)).digest('hex');
      const { rows } = await this.db.query<Row>(
        `SELECT u.actor_id,s.scope FROM auth_sessions s JOIN users u ON u.id=s.user_id
         WHERE s.access_token_hash=$1 AND s.revoked_at IS NULL AND s.access_expires_at>now() AND u.status='active'`, [hash]);
      if (!rows[0]) throw new ForbiddenException('Invalid or expired access token');
      const url = String(req.originalUrl ?? req.url ?? '').split('?')[0];
      const allowEnrolment = url.endsWith('/auth/totp/verify') || /\/auth\/sessions(\/[^/]+)?$/.test(url);
      if (rows[0].scope !== 'full' && !allowEnrolment)
        throw new ForbiddenException('TOTP enrolment required before full access');
      actor = { id: String(rows[0].actor_id), role: 'viewer' };
    }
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
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : typeof req.query?.projectId === 'string' ? req.query.projectId : null;
    const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : typeof req.query?.siteId === 'string' ? req.query.siteId : null;
    const branchId = typeof req.body?.branchId === 'string' ? req.body.branchId : typeof req.query?.branchId === 'string' ? req.query.branchId : null;
    const departmentId = typeof req.body?.departmentId === 'string' ? req.body.departmentId : typeof req.query?.departmentId === 'string' ? req.query.departmentId : null;
    const costCenterId = typeof req.body?.costCenterId === 'string' ? req.body.costCenterId : typeof req.query?.costCenterId === 'string' ? req.query.costCenterId : null;
    const { rows } = await this.db.query<Row>(`
      SELECT
        (SELECT COUNT(*) FROM user_profiles WHERE legal_entity_id=$1 AND status='active') AS profiles,
        (SELECT id FROM user_profiles WHERE legal_entity_id=$1 AND actor_id=$2 AND status='active') AS profile_id,
        EXISTS(
          SELECT 1 FROM user_profiles up
          JOIN role_assignments a ON a.legal_entity_id=up.legal_entity_id AND a.actor_id=up.actor_id AND a.status='active'
          JOIN roles r ON r.id=a.role_id AND r.status='active'
          JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key=$3
          WHERE up.legal_entity_id=$1 AND up.actor_id=$2 AND up.status='active'
            AND (a.project_id IS NULL OR a.project_id=$4)
            AND (a.site_id IS NULL OR a.site_id=$5)
            AND (a.branch_id IS NULL OR a.branch_id=$6)
            AND (a.department_id IS NULL OR a.department_id=$7)
            AND (a.cost_center_id IS NULL OR a.cost_center_id=$8)
        ) AS permission_ok,
        EXISTS(
          SELECT 1 FROM permission_delegations d
          WHERE d.legal_entity_id=$1 AND d.to_actor_id=$2 AND d.permission_key=$3 AND d.status='active'
            AND d.starts_at<=now() AND (d.ends_at IS NULL OR d.ends_at>now())
            AND (d.project_id IS NULL OR d.project_id=$4)
            AND (d.site_id IS NULL OR d.site_id=$5)
            AND (d.branch_id IS NULL OR d.branch_id=$6)
            AND (d.department_id IS NULL OR d.department_id=$7)
            AND (d.cost_center_id IS NULL OR d.cost_center_id=$8)
        ) AS delegated_ok,
        EXISTS(
          SELECT 1 FROM role_assignments a
          JOIN roles r ON r.id=a.role_id AND r.status='active'
          JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key='roles.manage'
          WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND a.status='active'
        ) AS is_admin`,
      [entity, actorId, permission, projectId, siteId, branchId, departmentId, costCenterId]);
    const row = rows[0];
    if (Number(row.profiles) === 0) return { allowed: permissionBootstrapEnabled(), profileId: undefined, isAdmin: false };
    return {
      allowed: permission === '__identity__' ? Boolean(row.profile_id) : Boolean(row.permission_ok) || Boolean(row.delegated_ok),
      profileId: row.profile_id ? String(row.profile_id) : undefined,
      isAdmin: Boolean(row.is_admin),
    };
  }
}
