import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthorityApproval, AuthorityDecisionInput, AuthorityEvaluation, AuthorityLevel, AuthorityLimit, AuthorityOperation, AuthorityPeriod, CreateAuthorityDelegationInput, CreateAuthorityLimitInput, RequestAuthorityApprovalInput, UpdateAuthorityLimitInput } from '@mou/contracts';
import { DatabaseService, type Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityRepository, type AuthorityScope } from './authority.repository';

const unique = (e: unknown) => typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === '23505';
const money = (value: number) => Math.round(value * 100) / 100;
export const MAX_DELEGATION_DAYS = 90;

export function usageWindowStart(period: AuthorityPeriod, now = new Date()): string {
  if (period === 'per_day') return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  if (period === 'per_month') return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  return new Date(0).toISOString();
}

@Injectable()
export class AuthorityService {
  constructor(private readonly repo: AuthorityRepository, private readonly db: DatabaseService) {}

  listLimits(entity: string) { return this.repo.listLimits(entity); }

  async createLimit(input: CreateAuthorityLimitInput, actor: Actor) {
    const hasRole = input.roleId != null, hasActor = input.actorId != null;
    if (hasRole === hasActor) throw new BadRequestException('Exactly one of roleId or actorId is required');
    try {
      return await this.db.transaction(async c => {
        if (!await this.repo.validateLimitScope(input, c)) throw new BadRequestException('Role, actor, or scope does not belong to the legal entity');
        const limit = await this.repo.createLimit({ ...input, currency: input.currency.toUpperCase() }, actor, c);
        await this.repo.audit(actor, input.legalEntityId, 'authority_limit.created', 'authority_limit', limit.id, null, limit, c);
        return limit;
      });
    } catch (e) {
      if (unique(e)) throw new ConflictException('An active authority limit already exists for this holder, operation, currency, and scope');
      throw e;
    }
  }

  async updateLimit(id: string, input: UpdateAuthorityLimitInput, actor: Actor) {
    try {
      return await this.db.transaction(async c => {
        const before = await this.repo.getLimit(id, input.legalEntityId, c);
        if (!before) throw new NotFoundException('Authority limit not found for legal entity');
        const merged = {
          ...before, ...input,
          branchId: input.branchId !== undefined ? input.branchId : before.branchId,
          departmentId: input.departmentId !== undefined ? input.departmentId : before.departmentId,
          projectId: input.projectId !== undefined ? input.projectId : before.projectId,
          siteId: input.siteId !== undefined ? input.siteId : before.siteId,
        };
        if (!await this.repo.validateLimitScope(merged, c)) throw new BadRequestException('Scope does not belong to the legal entity');
        const updated = await this.repo.updateLimit(id, merged, actor, c);
        if (!updated) throw new ConflictException({ message: 'Authority limit version conflict', serverVersion: before.version, serverSnapshot: before });
        await this.repo.audit(actor, input.legalEntityId, 'authority_limit.updated', 'authority_limit', id, before, updated, c);
        return updated;
      });
    } catch (e) {
      if (unique(e)) throw new ConflictException('An active authority limit already exists for this holder, operation, currency, and scope');
      throw e;
    }
  }

  archiveLimit(id: string, entity: string, version: number, actor: Actor) {
    return this.updateLimit(id, { legalEntityId: entity, expectedVersion: version, status: 'archived' }, actor);
  }

  listDelegations(entity: string, delegateActorId?: string) { return this.repo.listDelegations(entity, delegateActorId); }

  async createDelegation(input: CreateAuthorityDelegationInput, actor: Actor) {
    if (input.delegatorActorId === input.delegateActorId) throw new BadRequestException('Delegator and delegate must be different actors');
    const permissions = [...new Set(input.permissions ?? [])];
    if (!permissions.length) throw new BadRequestException('At least one permission must be delegated');
    const reason = (input.reason ?? '').trim();
    if (reason.length < 10) throw new BadRequestException('A written reason of at least 10 characters is required');
    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const endsAt = new Date(input.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new BadRequestException('Delegation window dates are invalid');
    if (endsAt <= startsAt) throw new BadRequestException('Delegation endsAt must be after startsAt');
    if (endsAt.getTime() - startsAt.getTime() > MAX_DELEGATION_DAYS * 24 * 60 * 60 * 1000)
      throw new BadRequestException(`Delegation window cannot exceed ${MAX_DELEGATION_DAYS} days`);
    return this.db.transaction(async c => {
      if (!await this.repo.profileExists(input.delegatorActorId, input.legalEntityId, c))
        throw new BadRequestException('Delegator has no active user profile in this legal entity');
      if (!await this.repo.profileExists(input.delegateActorId, input.legalEntityId, c))
        throw new BadRequestException('Delegate has no active user profile in this legal entity');
      for (const permission of permissions) {
        // Only permissions the delegator actually holds through a role assignment can be handed on;
        // re-delegating a delegated permission is refused, so no delegation chains exist in Phase 1.
        if (!await this.repo.roleHolds(input.delegatorActorId, input.legalEntityId, permission, input, c))
          throw new BadRequestException(`Delegator does not hold ${permission} in this scope and cannot delegate it`);
      }
      const delegation = await this.repo.createDelegation({ ...input, permissions, reason, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() }, actor, c);
      await this.repo.audit(actor, input.legalEntityId, 'authority_delegation.created', 'authority_delegation', delegation.id, null, delegation, c);
      return delegation;
    });
  }

  async revokeDelegation(id: string, entity: string, actor: Actor) {
    return this.db.transaction(async c => {
      const delegation = await this.repo.revokeDelegation(id, entity, actor, c);
      if (!delegation) throw new NotFoundException('Active delegation not found for legal entity');
      await this.repo.audit(actor, entity, 'authority_delegation.revoked', 'authority_delegation', id, null, delegation, c);
      return delegation;
    });
  }

  async evaluate(actor: Actor, input: { legalEntityId: string; operation: AuthorityOperation; amount: number; currency: string } & AuthorityScope, c?: Queryable): Promise<AuthorityEvaluation> {
    const amount = money(input.amount);
    if (!(amount > 0)) throw new BadRequestException('amount must be greater than zero');
    const currency = String(input.currency ?? '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException('currency must be a 3-letter ISO code');
    const scope: AuthorityScope = { branchId: input.branchId ?? null, departmentId: input.departmentId ?? null, projectId: input.projectId ?? null, siteId: input.siteId ?? null };
    if (!await this.repo.hasPermission(actor.id, input.legalEntityId, 'finance.request', scope, c))
      throw new ForbiddenException('Permission denied: finance.request');
    const limits = await this.repo.effectiveLimits(actor.id, input.legalEntityId, input.operation, currency, scope, c);
    let best: { limit: AuthorityLimit; source: AuthorityEvaluation['source']; used: number } | null = null;
    for (const item of limits) {
      const used = item.limit.period === 'per_transaction' ? 0 : await this.repo.usedAmount(actor.id, input.legalEntityId, input.operation, currency, usageWindowStart(item.limit.period), c);
      const within = amount <= item.limit.maxAmount && (item.limit.period === 'per_transaction' || used + amount <= item.limit.maxAmount);
      if (within && (!best || item.limit.maxAmount > best.limit.maxAmount)) best = { limit: item.limit, source: item.source, used };
    }
    const highest = await this.repo.highestLimit(input.legalEntityId, input.operation, currency, scope, c);
    const top = limits[0] ?? null;
    if (best) {
      return {
        allowed: true, level: 'level_1', operation: input.operation, currency, amount, maxAmount: best.limit.maxAmount,
        limitId: best.limit.id, source: best.source, usedAmount: best.used, period: best.limit.period,
        requiresApproval: true, escalationTarget: null, highestEntityLimit: highest,
      };
    }
    const level: AuthorityLevel = highest !== null && amount <= highest ? 'level_2' : 'level_3';
    const usedTop = top && top.limit.period !== 'per_transaction'
      ? await this.repo.usedAmount(actor.id, input.legalEntityId, input.operation, currency, usageWindowStart(top.limit.period), c)
      : 0;
    return {
      allowed: false, level, operation: input.operation, currency, amount,
      maxAmount: top ? top.limit.maxAmount : null, limitId: top ? top.limit.id : null,
      source: top ? top.source : 'none', usedAmount: usedTop, period: top ? top.limit.period : null,
      requiresApproval: true, escalationTarget: level === 'level_3' ? 'entity_owner' : null, highestEntityLimit: highest,
    };
  }

  async check(actor: Actor, input: { legalEntityId: string; operation: AuthorityOperation; amount: number; currency: string } & AuthorityScope) {
    return this.evaluate(actor, input);
  }

  async requestApproval(actor: Actor, input: RequestAuthorityApprovalInput) {
    return this.db.transaction(async c => {
      // The ceiling is checked against usage and then a row is inserted. Holding the holder's
      // usage lock for the rest of this transaction makes that pair atomic, so two parallel
      // requests can never both fit under a ceiling they jointly exceed.
      await this.repo.lockUsage(actor.id, input.legalEntityId, input.operation, input.currency.toUpperCase(), c);
      const evaluation = await this.evaluate(actor, input, c);
      const approval = await this.repo.createApproval({
        legalEntityId: input.legalEntityId, operation: input.operation, entityType: input.entityType, entityId: input.entityId,
        amount: evaluation.amount, currency: evaluation.currency,
        scope: { branchId: input.branchId ?? null, departmentId: input.departmentId ?? null, projectId: input.projectId ?? null, siteId: input.siteId ?? null },
        requestedBy: actor.id, requestedRole: actor.role, requiredLevel: evaluation.level,
        snapshot: { evaluation, capturedAt: new Date().toISOString() },
      }, c);
      await this.repo.audit(actor, input.legalEntityId, 'authority_approval.requested', 'authority_approval', approval.id, null, { ...approval, level: evaluation.level }, c);
      return { ...approval, evaluation };
    });
  }

  async decide(actor: Actor, id: string, input: AuthorityDecisionInput) {
    return this.db.transaction(async c => {
      const approval = await this.repo.getApproval(id, input.legalEntityId, c);
      if (!approval) throw new NotFoundException('Authority approval not found for legal entity');
      if (approval.status !== 'pending' && approval.status !== 'escalated')
        throw new ConflictException({ message: 'Authority approval already decided', status: approval.status });
      if (approval.requestedBy === actor.id)
        throw new ConflictException({ message: 'Segregation of duties: the requester cannot decide their own request', code: 'segregation_of_duties' });
      const reason = input.reason?.trim() ? input.reason.trim() : null;
      if (input.decision !== 'approve' && (!reason || reason.length < 3))
        throw new BadRequestException('A reason is required to reject or return a request');
      const scope: AuthorityScope = { branchId: approval.branchId, departmentId: approval.departmentId, projectId: approval.projectId, siteId: approval.siteId };
      let status: AuthorityApproval['status'];
      let action: string;
      if (input.decision === 'approve') {
        const escalation = approval.requiredLevel === 'level_3';
        const permission = escalation ? 'roles.manage' : 'finance.approve';
        if (!await this.repo.hasPermission(actor.id, input.legalEntityId, permission, scope))
          throw new ForbiddenException(`Permission denied: ${permission}`);
        if (!escalation) {
          const limits = await this.repo.effectiveLimits(actor.id, input.legalEntityId, approval.operation, approval.currency, scope);
          const covering = limits.find(item => approval.amount <= item.limit.maxAmount);
          if (!covering) throw new ForbiddenException({ message: 'Approver authority limit is below the requested amount', code: 'limit_exceeded', maxAmount: limits[0]?.limit.maxAmount ?? 0 });
        }
        status = 'approved';
        action = escalation ? 'authority_approval.approved_escalated' : 'authority_approval.approved';
      } else {
        if (!await this.repo.hasPermission(actor.id, input.legalEntityId, 'finance.approve', scope))
          throw new ForbiddenException('Permission denied: finance.approve');
        status = input.decision === 'reject' ? 'rejected' : 'returned';
        action = input.decision === 'reject' ? 'authority_approval.rejected' : 'authority_approval.returned';
      }
      const updated = await this.repo.decideApproval(id, input.legalEntityId, actor.id, status, reason, c);
      if (!updated) throw new ConflictException({ message: 'Authority approval already decided' });
      await this.repo.audit(actor, input.legalEntityId, action, 'authority_approval', id, approval, updated, c);
      return updated;
    });
  }

  listApprovals(entity: string, status?: string) { return this.repo.listApprovals(entity, status); }
}
