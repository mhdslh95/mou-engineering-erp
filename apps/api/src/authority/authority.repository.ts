import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { AuthorityApproval, AuthorityApprovalStatus, AuthorityDelegation, AuthorityLimit, AuthorityOperation, AuthorityPeriod, CreateAuthorityDelegationInput, CreateAuthorityLimitInput, PermissionKey, UpdateAuthorityLimitInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { PERMISSION_EXISTS, ROLE_PERMISSION_EXISTS } from '../common/authority-sql';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
const num = (v: unknown) => Number(v);
const nullable = (v: unknown) => (v === null || v === undefined ? null : String(v));

export interface AuthorityScope { branchId?: string | null; departmentId?: string | null; projectId?: string | null; siteId?: string | null; }
export type LimitSource = 'actor_limit' | 'role_limit' | 'delegated_limit';
export interface EffectiveLimit { limit: AuthorityLimit; source: LimitSource; }

@Injectable()
export class AuthorityRepository {
  constructor(private readonly db: DatabaseService) {}
  private q(c?: Queryable) { return c ?? this.db; }
  private scopeParams(scope: AuthorityScope) { return [scope.branchId ?? null, scope.departmentId ?? null, scope.projectId ?? null, scope.siteId ?? null]; }
  private mapLimit(r: Row): AuthorityLimit {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), roleId: nullable(r.role_id), actorId: nullable(r.actor_id),
      operation: r.operation as AuthorityOperation, currency: String(r.currency), maxAmount: num(r.max_amount),
      period: r.period as AuthorityPeriod, branchId: nullable(r.branch_id), departmentId: nullable(r.department_id),
      projectId: nullable(r.project_id), siteId: nullable(r.site_id), status: r.status as AuthorityLimit['status'],
      version: num(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }
  private mapApproval(r: Row): AuthorityApproval {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), operation: r.operation as AuthorityOperation,
      entityType: String(r.entity_type), entityId: String(r.entity_id), amount: num(r.amount), currency: String(r.currency),
      branchId: nullable(r.branch_id), departmentId: nullable(r.department_id), projectId: nullable(r.project_id), siteId: nullable(r.site_id),
      requestedBy: String(r.requested_by), requestedRole: String(r.requested_role), requiredLevel: r.required_level as AuthorityApproval['requiredLevel'],
      status: r.status as AuthorityApprovalStatus, decidedBy: nullable(r.decided_by), decidedAt: r.decided_at ? iso(r.decided_at) : null,
      decisionReason: nullable(r.decision_reason), createdAt: iso(r.created_at),
    };
  }
  private async mapDelegation(r: Row, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT permission_key FROM authority_delegation_permissions WHERE delegation_id=$1 ORDER BY permission_key`, [r.id]);
    const delegation: AuthorityDelegation = {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), delegatorActorId: String(r.delegator_actor_id),
      delegateActorId: String(r.delegate_actor_id), permissions: rows.map(x => String(x.permission_key)) as PermissionKey[],
      branchId: nullable(r.branch_id), departmentId: nullable(r.department_id), projectId: nullable(r.project_id), siteId: nullable(r.site_id),
      reason: String(r.reason), startsAt: iso(r.starts_at), endsAt: iso(r.ends_at), status: r.status as AuthorityDelegation['status'],
      revokedAt: r.revoked_at ? iso(r.revoked_at) : null, revokedBy: nullable(r.revoked_by), createdAt: iso(r.created_at),
    };
    return delegation;
  }

  async hasPermission(actorId: string, entity: string, permission: string, scope: AuthorityScope, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT (${PERMISSION_EXISTS}) AS allowed`, [entity, actorId, permission, ...this.scopeParams(scope)]);
    return Boolean(rows[0].allowed);
  }
  async roleHolds(actorId: string, entity: string, permission: string, scope: AuthorityScope, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT (${ROLE_PERMISSION_EXISTS}) AS held`, [entity, actorId, permission, ...this.scopeParams(scope)]);
    return Boolean(rows[0].held);
  }

  async listLimits(entity: string) {
    const { rows } = await this.db.query<Row>(`SELECT * FROM authority_limits WHERE legal_entity_id=$1 ORDER BY operation,currency,max_amount DESC`, [entity]);
    return rows.map(r => this.mapLimit(r));
  }
  async getLimit(id: string, entity: string, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT * FROM authority_limits WHERE id=$1 AND legal_entity_id=$2`, [id, entity]);
    return rows[0] ? this.mapLimit(rows[0]) : null;
  }
  async validateLimitScope(input: { legalEntityId: string; roleId?: string | null; actorId?: string | null } & AuthorityScope, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT
      ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM roles WHERE id=$2 AND legal_entity_id=$1 AND status='active')) AS role_ok,
      ($3::text IS NULL OR EXISTS(SELECT 1 FROM user_profiles WHERE legal_entity_id=$1 AND actor_id=$3 AND status='active')) AS actor_ok,
      ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=$4 AND legal_entity_id=$1)) AS branch_ok,
      ($5::uuid IS NULL OR EXISTS(SELECT 1 FROM departments WHERE id=$5 AND legal_entity_id=$1)) AS department_ok,
      ($6::uuid IS NULL OR EXISTS(SELECT 1 FROM projects WHERE id=$6 AND legal_entity_id=$1)) AS project_ok,
      ($7::uuid IS NULL OR EXISTS(SELECT 1 FROM sites s JOIN projects p ON p.id=s.project_id WHERE s.id=$7 AND p.legal_entity_id=$1)) AS site_ok`,
      [input.legalEntityId, input.roleId ?? null, input.actorId ?? null, input.branchId ?? null, input.departmentId ?? null, input.projectId ?? null, input.siteId ?? null]);
    const r = rows[0];
    return Boolean(r.role_ok && r.actor_ok && r.branch_ok && r.department_ok && r.project_ok && r.site_ok);
  }
  async createLimit(input: CreateAuthorityLimitInput, actor: Actor, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`INSERT INTO authority_limits(id,legal_entity_id,role_id,actor_id,operation,currency,max_amount,period,branch_id,department_id,project_id,site_id,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13) RETURNING *`,
      [input.id ?? randomUUID(), input.legalEntityId, input.roleId ?? null, input.actorId ?? null, input.operation, input.currency,
        input.maxAmount, input.period ?? 'per_transaction', input.branchId ?? null, input.departmentId ?? null, input.projectId ?? null, input.siteId ?? null, actor.id]);
    return this.mapLimit(rows[0]);
  }
  async updateLimit(id: string, input: UpdateAuthorityLimitInput, actor: Actor, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`UPDATE authority_limits SET
        max_amount=COALESCE($3,max_amount), period=COALESCE($4,period), status=COALESCE($5,status),
        branch_id=$6, department_id=$7, project_id=$8, site_id=$9,
        version=version+1, updated_by=$10, updated_at=now()
      WHERE id=$1 AND legal_entity_id=$2 AND version=$11 RETURNING *`,
      [id, input.legalEntityId, input.maxAmount ?? null, input.period ?? null, input.status ?? null,
        input.branchId ?? null, input.departmentId ?? null, input.projectId ?? null, input.siteId ?? null, actor.id, input.expectedVersion]);
    return rows[0] ? this.mapLimit(rows[0]) : null;
  }
  async effectiveLimits(actorId: string, entity: string, operation: AuthorityOperation, currency: string, scope: AuthorityScope, c?: Queryable): Promise<EffectiveLimit[]> {
    const params = [entity, actorId, operation, currency, ...this.scopeParams(scope)];
    const limitWhere = `l.legal_entity_id=$1 AND l.operation=$3 AND l.currency=$4 AND l.status='active'
        AND (l.branch_id IS NULL OR l.branch_id=$5) AND (l.department_id IS NULL OR l.department_id=$6)
        AND (l.project_id IS NULL OR l.project_id=$7) AND (l.site_id IS NULL OR l.site_id=$8)`;
    const assignmentScope = `(a.branch_id IS NULL OR a.branch_id=$5) AND (a.department_id IS NULL OR a.department_id=$6)
        AND (a.project_id IS NULL OR a.project_id=$7) AND (a.site_id IS NULL OR a.site_id=$8)`;
    const direct = await this.q(c).query<Row>(`SELECT l.* FROM authority_limits l WHERE ${limitWhere} AND l.actor_id=$2`, params);
    const byRole = await this.q(c).query<Row>(`SELECT l.* FROM authority_limits l
      JOIN role_assignments a ON a.legal_entity_id=l.legal_entity_id AND a.role_id=l.role_id AND a.actor_id=$2 AND a.status='active' AND ${assignmentScope}
      WHERE ${limitWhere} AND l.role_id IS NOT NULL`, params);
    // A delegated limit is the delegator's own limit, never a larger one: the delegation only
    // makes the delegator's role limits usable by the delegate while the window is open.
    const delegated = await this.q(c).query<Row>(`SELECT l.* FROM authority_limits l
      JOIN role_assignments da ON da.legal_entity_id=l.legal_entity_id AND da.role_id=l.role_id AND da.status='active'
      JOIN authority_delegations d ON d.legal_entity_id=da.legal_entity_id AND d.delegator_actor_id=da.actor_id AND d.delegate_actor_id=$2
        AND d.status='active' AND now()>=d.starts_at AND now()<d.ends_at
        AND (d.branch_id IS NULL OR d.branch_id=$5) AND (d.department_id IS NULL OR d.department_id=$6)
        AND (d.project_id IS NULL OR d.project_id=$7) AND (d.site_id IS NULL OR d.site_id=$8)
        AND (da.branch_id IS NULL OR d.branch_id IS NULL OR da.branch_id=d.branch_id)
        AND (da.department_id IS NULL OR d.department_id IS NULL OR da.department_id=d.department_id)
        AND (da.project_id IS NULL OR d.project_id IS NULL OR da.project_id=d.project_id)
        AND (da.site_id IS NULL OR d.site_id IS NULL OR da.site_id=d.site_id)
      JOIN authority_delegation_permissions dp ON dp.delegation_id=d.id AND dp.permission_key='finance.approve'
      WHERE ${limitWhere} AND l.role_id IS NOT NULL`, params);
    const seen = new Set<string>();
    const rows: EffectiveLimit[] = [];
    for (const [source, result] of [['actor_limit', direct], ['role_limit', byRole], ['delegated_limit', delegated]] as const) {
      for (const row of result.rows) {
        const limit = this.mapLimit(row);
        if (seen.has(limit.id)) continue;
        seen.add(limit.id);
        rows.push({ limit, source });
      }
    }
    return rows.sort((a, b) => b.limit.maxAmount - a.limit.maxAmount);
  }
  async highestLimit(entity: string, operation: AuthorityOperation, currency: string, scope: AuthorityScope, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT MAX(max_amount) AS max_amount FROM authority_limits
      WHERE legal_entity_id=$1 AND operation=$2 AND currency=$3 AND status='active'
        AND (branch_id IS NULL OR branch_id=$4) AND (department_id IS NULL OR department_id=$5)
        AND (project_id IS NULL OR project_id=$6) AND (site_id IS NULL OR site_id=$7)`,
      [entity, operation, currency, ...this.scopeParams(scope)]);
    return rows[0]?.max_amount === null || rows[0]?.max_amount === undefined ? null : num(rows[0].max_amount);
  }
  async usedAmount(actorId: string, entity: string, operation: AuthorityOperation, currency: string, sinceIso: string, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT COALESCE(SUM(amount),0) AS total FROM authority_approvals
      WHERE legal_entity_id=$1 AND requested_by=$2 AND operation=$3 AND currency=$4 AND status IN ('pending','approved') AND created_at >= $5::timestamptz`,
      [entity, actorId, operation, currency, sinceIso]);
    return num(rows[0].total);
  }

  async listDelegations(entity: string, delegateActorId?: string) {
    const { rows } = await this.db.query<Row>(`SELECT * FROM authority_delegations WHERE legal_entity_id=$1 AND ($2::text IS NULL OR delegate_actor_id=$2) ORDER BY created_at DESC`, [entity, delegateActorId ?? null]);
    return Promise.all(rows.map(r => this.mapDelegation(r)));
  }
  async getDelegation(id: string, entity: string, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT * FROM authority_delegations WHERE id=$1 AND legal_entity_id=$2`, [id, entity]);
    return rows[0] ? this.mapDelegation(rows[0], c) : null;
  }
  async createDelegation(input: CreateAuthorityDelegationInput & { startsAt: string }, actor: Actor, c?: Queryable) {
    const id = input.id ?? randomUUID();
    const { rows } = await this.q(c).query<Row>(`INSERT INTO authority_delegations(id,legal_entity_id,delegator_actor_id,delegate_actor_id,reason,branch_id,department_id,project_id,site_id,starts_at,ends_at,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [id, input.legalEntityId, input.delegatorActorId, input.delegateActorId, input.reason, input.branchId ?? null, input.departmentId ?? null, input.projectId ?? null, input.siteId ?? null, input.startsAt, input.endsAt, actor.id]);
    for (const permission of [...new Set(input.permissions)]) await this.q(c).query(`INSERT INTO authority_delegation_permissions(delegation_id,permission_key) VALUES($1,$2)`, [id, permission]);
    return this.mapDelegation(rows[0], c);
  }
  async revokeDelegation(id: string, entity: string, actor: Actor, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`UPDATE authority_delegations SET status='revoked',revoked_at=now(),revoked_by=$3 WHERE id=$1 AND legal_entity_id=$2 AND status='active' RETURNING *`, [id, entity, actor.id]);
    return rows[0] ? this.mapDelegation(rows[0], c) : null;
  }
  // Serialises cumulative usage per holder so a check-then-insert cannot be raced by a
  // parallel request from the same actor on the same operation and currency.
  async lockUsage(actorId: string, entity: string, operation: AuthorityOperation, currency: string, c?: Queryable) {
    await this.q(c).query(`INSERT INTO authority_usage_locks(legal_entity_id,holder_actor_id,operation,currency) VALUES($1,$2,$3,$4)
      ON CONFLICT (legal_entity_id,holder_actor_id,operation,currency) DO NOTHING`, [entity, actorId, operation, currency]);
    await this.q(c).query(`SELECT 1 AS locked FROM authority_usage_locks
      WHERE legal_entity_id=$1 AND holder_actor_id=$2 AND operation=$3 AND currency=$4 FOR UPDATE`, [entity, actorId, operation, currency]);
  }
  async profileExists(actorId: string, entity: string, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT EXISTS(SELECT 1 FROM user_profiles WHERE legal_entity_id=$1 AND actor_id=$2 AND status='active') AS ok`, [entity, actorId]);
    return Boolean(rows[0].ok);
  }

  async listApprovals(entity: string, status?: string) {
    const { rows } = await this.db.query<Row>(`SELECT * FROM authority_approvals WHERE legal_entity_id=$1 AND ($2::text IS NULL OR status=$2) ORDER BY created_at DESC LIMIT 200`, [entity, status ?? null]);
    return rows.map(r => this.mapApproval(r));
  }
  async getApproval(id: string, entity: string, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`SELECT * FROM authority_approvals WHERE id=$1 AND legal_entity_id=$2`, [id, entity]);
    return rows[0] ? this.mapApproval(rows[0]) : null;
  }
  async createApproval(input: { legalEntityId: string; operation: AuthorityOperation; entityType: string; entityId: string; amount: number; currency: string; scope: AuthorityScope; requestedBy: string; requestedRole: string; requiredLevel: AuthorityApproval['requiredLevel']; snapshot: unknown }, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`INSERT INTO authority_approvals(id,legal_entity_id,operation,entity_type,entity_id,amount,currency,branch_id,department_id,project_id,site_id,requested_by,requested_role,required_level,status,authority_snapshot)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [randomUUID(), input.legalEntityId, input.operation, input.entityType, input.entityId, input.amount, input.currency,
        input.scope.branchId ?? null, input.scope.departmentId ?? null, input.scope.projectId ?? null, input.scope.siteId ?? null,
        input.requestedBy, input.requestedRole, input.requiredLevel, input.requiredLevel === 'level_3' ? 'escalated' : 'pending', JSON.stringify(input.snapshot)]);
    return this.mapApproval(rows[0]);
  }
  async decideApproval(id: string, entity: string, decidedBy: string, status: AuthorityApprovalStatus, reason: string | null, c?: Queryable) {
    const { rows } = await this.q(c).query<Row>(`UPDATE authority_approvals SET status=$3,decided_by=$4,decided_at=now(),decision_reason=$5,updated_at=now()
      WHERE id=$1 AND legal_entity_id=$2 AND status IN ('pending','escalated') RETURNING *`, [id, entity, status, decidedBy, reason]);
    return rows[0] ? this.mapApproval(rows[0]) : null;
  }
  async audit(actor: Actor, entity: string, action: string, type: string, id: string, before: unknown, after: unknown, c?: Queryable) {
    await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), entity, actor.id, actor.role, action, type, id, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }
}
