import { CanActivate, CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor, SetMetadata, createParamDecorator } from '@nestjs/common';
import { catchError } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../database/database.service';
import type { Request } from './actor';

/** Sensitive actions that require an explicit, replay-safe confirmation from the caller. */
export type ConfirmedAction = 'archive' | 'delete' | 'approve' | 'reject' | 'release' | 'role_change' | 'authority_change';
export const CONFIRMATION_KEY = 'required_confirmation';
export const RequireConfirmation = (action: ConfirmedAction) => SetMetadata(CONFIRMATION_KEY, action);

export interface Confirmation {
  action: ConfirmedAction;
  target: string;
  idempotencyKey: string;
}

export const CurrentConfirmation = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Confirmation | undefined => {
    const value = ctx.switchToHttp().getRequest<Request>().confirmation;
    return value ? { action: value.action as ConfirmedAction, target: value.target, idempotencyKey: value.idempotencyKey } : undefined;
  });

const unconfirmed = (message: string) => new HttpException({ code: 'confirmation_required', message }, 428);

/**
 * Server-side confirmation gate for sensitive operations (P1-08B.4).
 *
 * The caller must repeat the action it is asking for (`x-confirm-action`) and name the target
 * (`x-confirm-target`), and must supply an idempotency key (`x-idempotency-key`). The first
 * confirmation with a given key is recorded for that actor; replaying the same key is refused
 * with 409, so a retried request cannot execute a sensitive operation twice.
 */
@Injectable()
export class ConfirmationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: DatabaseService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const action = this.reflector.getAllAndOverride<ConfirmedAction | undefined>(CONFIRMATION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!action) return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    const confirmedAction = req.header('x-confirm-action');
    const target = req.header('x-confirm-target') ?? '';
    const idempotencyKey = req.header('x-idempotency-key') ?? '';
    if (!confirmedAction) throw unconfirmed(`This operation requires the x-confirm-action header set to ${action}`);
    if (confirmedAction !== action) throw unconfirmed(`x-confirm-action must be ${action}`);
    const expectedTarget = typeof req.params?.id === 'string' ? req.params.id : typeof req.body?.id === 'string' ? req.body.id : '';
    if (!target) throw unconfirmed('This operation requires the x-confirm-target header naming the object');
    if (expectedTarget && target !== expectedTarget) {
      throw unconfirmed('x-confirm-target must match the object this request acts on');
    }
    if (idempotencyKey.length < 8) throw unconfirmed('This operation requires an x-idempotency-key header of at least 8 characters');
    const actor = req.actor;
    const actorId = actor?.id ?? 'unauthenticated';
    const entity = typeof req.body?.legalEntityId === 'string' ? req.body.legalEntityId : null;
    const cutoff = new Date(Date.now() - 86400000).toISOString();
    await this.db.query('DELETE FROM operation_confirmations WHERE created_at < $1::timestamptz', [cutoff]);
    try {
      await this.db.query(
        `INSERT INTO operation_confirmations(id,actor_id,action,target,idempotency_key,legal_entity_id)
         VALUES($1,$2,$3,$4,$5,$6::uuid)`,
        [randomUUID(), actorId, action, target, idempotencyKey, entity]);
    } catch (error) {
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        throw new HttpException({ code: 'confirmation_replayed', message: 'This idempotency key was already used for a confirmation' }, 409);
      }
      throw error;
    }
    req.confirmation = { action, target, idempotencyKey };
    return true;
  }
}

/**
 * Releases a recorded confirmation when the handler fails, so a failed attempt does not burn the
 * caller's idempotency key: the same key can be retried after the underlying problem is fixed.
 */
@Injectable()
export class ConfirmationInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly db: DatabaseService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): ReturnType<CallHandler['handle']> {
    const action = this.reflector.getAllAndOverride<ConfirmedAction | undefined>(CONFIRMATION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!action) return next.handle();
    const req = ctx.switchToHttp().getRequest<Request>();
    return next.handle().pipe(catchError(async (error: unknown) => {
      await this.release(req);
      throw error;
    }));
  }

  private async release(req: Request): Promise<void> {
    const confirmation = req.confirmation;
    if (!confirmation) return;
    const actorId = req.actor?.id ?? 'unauthenticated';
    try {
      await this.db.query(
        'DELETE FROM operation_confirmations WHERE actor_id=$1 AND action=$2 AND target=$3 AND idempotency_key=$4',
        [actorId, confirmation.action, confirmation.target, confirmation.idempotencyKey]);
    } catch {
      // Releasing is best effort: the confirmation sweep still bounds the table.
    }
  }
}
