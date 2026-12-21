import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import type {
  CreateDelegationDto, CreateFinancialLimitDto, CreateSpendApprovalDto, DecideSpendApprovalDto, UpdateFinancialLimitDto,
} from './authority.dto';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export interface Delegation {
  id: string; legalEntityId: string; fromActorId: string; toActorId: string; permissionKey: string;
  projectId: string | null; siteId: string | null; branchId: string | null; departmentId: string | null; costCenterId: string | null;
  startsAt: string; endsAt: string | null; status: string; reason: string | null;
  createdBy: string; createdAt: string; revokedBy: string | null; revokedAt: string | null;
}
export interface FinancialLimit {
  id: string; legalEntityId: string; roleId: string | null; actorId: string | null; currency: string;
  maxAmount: number; requiresSecondApproval: boolean; status: string; version: number;
  createdAt: string; updatedAt: string;
}
export interface SpendApproval {
  id: string; legalEntityId: string; documentType: string; documentId: string | null; amount: number; currency: string;
  requestedBy: string; approvedBy: string | null; secondApproverId: string | null; status: string;
  note: string | null; createdAt: string; decidedAt: string | null;
}
export interface EffectiveLimit { maxAmount: number | null; requiresSecondApproval: boolean; }

@Injectable()
export class AuthorityService {
  constructor(private readonly db: DatabaseService) {}

  private mapDelegation(r: Row): Delegation {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id),
      fromActorId: String(r.from_actor_id), toActorId: String(r.to_actor_id), permissionKey: String(r.permission_key),
      projectId: r.project_id ? String(r.project_id) : null, siteId: r.site_id ? String(r.site_id) : null,
      branchId: r.branch_id ? String(r.branch_id) : null, departmentId: r.department_id ? String(r.department_id) : null,
      costCenterId: r.cost_center_id ? String(r.cost_center_id) : null,
      startsAt: iso(r.starts_at), endsAt: r.ends_at ? iso(r.ends_at) : null,
      status: String(r.status), reason: r.reason ? String(r.reason) : null,
      createdBy: String(r.created_by), createdAt: iso(r.created_at),
      revokedBy: r.revoked_by ? String(r.revoked_by) : null, revokedAt: r.revoked_at ? iso(r.revoked_at) : null,
    };
  }
  private mapLimit(r: Row): FinancialLimit {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id),
      roleId: r.role_id ? String(r.role_id) : null, actorId: r.actor_id ? String(r.actor_id) : null,
      currency: String(r.currency), maxAmount: Number(r.max_amount),
      requiresSecondApproval: Boolean(r.requires_second_approval), status: String(r.status),
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }
  private mapSpend(r: Row): SpendApproval {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), documentType: String(r.document_type),
      documentId: r.document_id ? String(r.document_id) : null, amount: Number(r.amount), currency: String(r.currency),
      requestedBy: String(r.requested_by), approvedBy: r.approved_by ? String(r.approved_by) : null,
      secondApproverId: r.second_approver_id ? String(r.second_approver_id) : null, status: String(r.status),
      note: r.note ? String(r.note) : null, createdAt: iso(r.created_at), decidedAt: r.decided_at ? iso(r.decided_at) : null,
    };
  }

  private async audit(actor: Actor, entity: string, action: string, entityType: string, id: string, before: unknown, after: unknown, c: Queryable) {
    await c.query(
      `INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), entity, actor.id, actor.role, action, entityType, id, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }

  async listDelegations(entity: string, toActorId?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM permission_delegations WHERE legal_entity_id=$1::uuid AND ($2::text IS NULL OR to_actor_id=$2::text)
       ORDER BY created_at DESC LIMIT 200`, [entity, toActorId ?? null]);
    return rows.map((r) => this.mapDelegation(r));
  }

  async getDelegation(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM permission_delegations WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.mapDelegation(rows[0]) : null;
  }

  async createDelegation(input: CreateDelegationDto, actor: Actor) {
    if (input.fromActorId === input.toActorId) throw new BadRequestException('Delegation source and target actors must differ');
    const startsAt = input.startsAt ?? new Date().toISOString();
    if (input.endsAt && new Date(input.endsAt).getTime() <= new Date(startsAt).getTime()) {
      throw new BadRequestException('Delegation end must be after its start');
    }
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>(
        `SELECT
           ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM projects WHERE id=$2::uuid AND legal_entity_id=$1::uuid)) AS project_ok,
           ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM sites s JOIN projects p ON p.id=s.project_id WHERE s.id=$3::uuid AND p.legal_entity_id=$1::uuid)) AS site_ok,
           ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=$4::uuid AND legal_entity_id=$1::uuid)) AS branch_ok,
           ($5::uuid IS NULL OR EXISTS(SELECT 1 FROM departments WHERE id=$5::uuid AND legal_entity_id=$1::uuid)) AS department_ok,
           ($6::uuid IS NULL OR EXISTS(SELECT 1 FROM cost_centers WHERE id=$6::uuid AND legal_entity_id=$1::uuid)) AS cost_center_ok`,
        [input.legalEntityId, input.projectId ?? null, input.siteId ?? null, input.branchId ?? null, input.departmentId ?? null, input.costCenterId ?? null]);
      const scope = rows[0];
      if (!scope.project_ok || !scope.site_ok || !scope.branch_ok || !scope.department_ok || !scope.cost_center_ok) {
        throw new BadRequestException('Delegation scope does not belong to legal entity');
      }
      const id = randomUUID();
      await c.query(
        `INSERT INTO permission_delegations(id,legal_entity_id,from_actor_id,to_actor_id,permission_key,project_id,site_id,branch_id,department_id,cost_center_id,starts_at,ends_at,reason,created_by)
         VALUES($1,$2,$3,$4,$5,$6::uuid,$7::uuid,$8::uuid,$9::uuid,$10::uuid,$11::timestamptz,$12::timestamptz,$13,$14)`,
        [id, input.legalEntityId, input.fromActorId, input.toActorId, input.permissionKey,
          input.projectId ?? null, input.siteId ?? null, input.branchId ?? null, input.departmentId ?? null, input.costCenterId ?? null,
          startsAt, input.endsAt ?? null, input.reason ?? null, actor.id]);
      const created = await this.getDelegation(id, input.legalEntityId, c);
      if (!created) throw new NotFoundException('Delegation could not be created');
      await this.audit(actor, input.legalEntityId, 'permission_delegation.created', 'permission_delegation', id, null, created, c);
      return created;
    });
  }

  async revokeDelegation(id: string, entity: string, actor: Actor, reason?: string | null) {
    return this.db.transaction(async (c) => {
      const before = await this.getDelegation(id, entity, c);
      if (!before) throw new NotFoundException('Delegation not found for legal entity');
      if (before.status !== 'active') throw new ConflictException('Delegation is already revoked');
      await c.query(
        `UPDATE permission_delegations SET status='revoked', revoked_by=$3, revoked_at=now(), reason=COALESCE($4::text,reason)
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid`,
        [id, entity, actor.id, reason ?? null]);
      const after = await this.getDelegation(id, entity, c);
      await this.audit(actor, entity, 'permission_delegation.revoked', 'permission_delegation', id, before, after, c);
      return after;
    });
  }

  async listLimits(entity: string) {
    const { rows } = await this.db.query<Row>(
      'SELECT * FROM financial_limits WHERE legal_entity_id=$1::uuid ORDER BY currency, created_at DESC LIMIT 200', [entity]);
    return rows.map((r) => this.mapLimit(r));
  }

  async effectiveLimit(actorId: string, entity: string, currency: string, c?: Queryable): Promise<EffectiveLimit> {
    const { rows } = await (c ?? this.db).query<Row>(
      `SELECT MAX(fl.max_amount) AS max_amount,
              MAX(CASE WHEN fl.requires_second_approval THEN 1 ELSE 0 END) AS second_approval
       FROM financial_limits fl
       WHERE fl.legal_entity_id=$1::uuid AND fl.status='active' AND fl.currency=$2::text
         AND (fl.actor_id=$3::text OR fl.role_id IN (
           SELECT ra.role_id FROM role_assignments ra
           WHERE ra.legal_entity_id=$1::uuid AND ra.actor_id=$3::text AND ra.status='active'))`,
      [entity, currency.toUpperCase(), actorId]);
    const row = rows[0] ?? {};
    return { maxAmount: num(row.max_amount), requiresSecondApproval: Number(row.second_approval ?? 0) === 1 };
  }

  async createLimit(input: CreateFinancialLimitDto, actor: Actor) {
    const hasRole = Boolean(input.roleId);
    const hasActor = Boolean(input.actorId);
    if (hasRole === hasActor) throw new BadRequestException('A financial limit targets exactly one role or one actor');
    const currency = input.currency.toUpperCase();
    return this.db.transaction(async (c) => {
      if (input.roleId) {
        const { rows } = await c.query<Row>('SELECT 1 AS ok FROM roles WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [input.roleId, input.legalEntityId]);
        if (!rows[0]) throw new BadRequestException('Role does not belong to legal entity');
      } else {
        const { rows } = await c.query<Row>(
          "SELECT 1 AS ok FROM user_profiles WHERE actor_id=$1::text AND legal_entity_id=$2::uuid AND status='active'",
          [input.actorId, input.legalEntityId]);
        if (!rows[0]) throw new BadRequestException('Actor has no active profile in legal entity');
      }
      const id = randomUUID();
      await c.query(
        `INSERT INTO financial_limits(id,legal_entity_id,role_id,actor_id,currency,max_amount,requires_second_approval,created_by,updated_by)
         VALUES($1,$2,$3::uuid,$4::text,$5,$6::numeric,$7,$8,$8)`,
        [id, input.legalEntityId, input.roleId ?? null, input.actorId ?? null, currency, input.maxAmount, input.requiresSecondApproval ?? false, actor.id]);
      const created = await this.getLimit(id, input.legalEntityId, c);
      if (!created) throw new NotFoundException('Financial limit could not be created');
      await this.audit(actor, input.legalEntityId, 'financial_limit.created', 'financial_limit', id, null, created, c);
      return created;
    });
  }

  async getLimit(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>('SELECT * FROM financial_limits WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.mapLimit(rows[0]) : null;
  }

  async updateLimit(id: string, input: UpdateFinancialLimitDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const before = await this.getLimit(id, input.legalEntityId, c);
      if (!before) throw new NotFoundException('Financial limit not found for legal entity');
      const { rows } = await c.query<Row>(
        `UPDATE financial_limits SET max_amount=COALESCE($3::numeric,max_amount),
           requires_second_approval=COALESCE($4::boolean,requires_second_approval), status=COALESCE($5::text,status),
           version=version+1, updated_by=$6, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND version=$7 RETURNING id`,
        [id, input.legalEntityId, input.maxAmount ?? null, input.requiresSecondApproval ?? null, input.status ?? null, actor.id, input.expectedVersion]);
      if (!rows[0]) throw new ConflictException({ message: 'Financial limit version conflict', serverVersion: before.version, serverSnapshot: before });
      const after = await this.getLimit(id, input.legalEntityId, c);
      await this.audit(actor, input.legalEntityId, 'financial_limit.updated', 'financial_limit', id, before, after, c);
      return after;
    });
  }

  async listSpendApprovals(entity: string, status?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM spend_approvals WHERE legal_entity_id=$1::uuid AND ($2::text IS NULL OR status=$2::text)
       ORDER BY created_at DESC LIMIT 200`, [entity, status ?? null]);
    return rows.map((r) => this.mapSpend(r));
  }

  async createSpendRequest(input: CreateSpendApprovalDto, actor: Actor) {
    const currency = input.currency.toUpperCase();
    const limit = await this.effectiveLimit(actor.id, input.legalEntityId, currency);
    if (limit.maxAmount === null) throw new BadRequestException('No financial limit is configured for this actor in this currency');
    if (input.amount > limit.maxAmount) throw new BadRequestException(`Amount exceeds the actor financial limit of ${limit.maxAmount} ${currency}`);
    return this.db.transaction(async (c) => {
      const id = randomUUID();
      await c.query(
        `INSERT INTO spend_approvals(id,legal_entity_id,document_type,document_id,amount,currency,requested_by,note)
         VALUES($1,$2,$3,$4::uuid,$5::numeric,$6,$7,$8)`,
        [id, input.legalEntityId, input.documentType, input.documentId ?? null, input.amount, currency, actor.id, input.note ?? null]);
      const { rows } = await c.query<Row>('SELECT * FROM spend_approvals WHERE id=$1::uuid', [id]);
      const created = this.mapSpend(rows[0]);
      await this.audit(actor, input.legalEntityId, 'spend_approval.requested', 'spend_approval', id, null, created, c);
      return created;
    });
  }

  async decideSpendRequest(id: string, input: DecideSpendApprovalDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>('SELECT * FROM spend_approvals WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, input.legalEntityId]);
      const before = rows[0] ? this.mapSpend(rows[0]) : null;
      if (!before) throw new NotFoundException('Spend approval not found for legal entity');
      if (before.status !== 'pending') throw new ConflictException(`Spend approval is already ${before.status}`);
      let secondApproverId: string | null = null;
      if (input.decision === 'approved') {
        if (before.requestedBy === actor.id) throw new BadRequestException('The requester cannot approve their own request');
        const approverLimit = await this.effectiveLimit(actor.id, before.legalEntityId, before.currency, c);
        if (approverLimit.maxAmount === null) throw new BadRequestException('No financial limit is configured for the approver in this currency');
        if (before.amount > approverLimit.maxAmount) throw new BadRequestException('Amount exceeds the approver financial limit');
        const requesterLimit = await this.effectiveLimit(before.requestedBy, before.legalEntityId, before.currency, c);
        if (requesterLimit.requiresSecondApproval) {
          if (!input.secondApproverId) throw new BadRequestException('A second approver is required for this amount');
          if (input.secondApproverId === before.requestedBy || input.secondApproverId === actor.id) {
            throw new BadRequestException('The second approver must differ from the requester and the first approver');
          }
          secondApproverId = input.secondApproverId;
        }
      }
      await c.query(
        `UPDATE spend_approvals SET status=$2::text, approved_by=$3::text, second_approver_id=$4::text,
           note=COALESCE($5::text,note), decided_at=now()
         WHERE id=$1::uuid`,
        [id, input.decision, input.decision === 'approved' ? actor.id : null, secondApproverId, input.note ?? null]);
      const { rows: after } = await c.query<Row>('SELECT * FROM spend_approvals WHERE id=$1::uuid', [id]);
      const updated = this.mapSpend(after[0]);
      await this.audit(actor, before.legalEntityId, `spend_approval.${input.decision}`, 'spend_approval', id, before, updated, c);
      return updated;
    });
  }
}
