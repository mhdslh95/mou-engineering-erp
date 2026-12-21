import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { OfflineOperationInput, OfflineOperationResult, SyncConflict } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import { ProjectsService } from '../projects/projects.service';
import type { Actor } from '../common/actor';

type Row = Record<string, unknown>;
const parseJson = (v: unknown): unknown => typeof v === 'string' ? JSON.parse(v) : v;

@Injectable()
export class OfflineService {
  constructor(private readonly db: DatabaseService, private readonly projects: ProjectsService) {}

  async sync(operations: OfflineOperationInput[], actor: Actor): Promise<OfflineOperationResult[]> {
    const results: OfflineOperationResult[] = [];
    for (const operation of operations) results.push(await this.syncOne(operation, actor));
    return results;
  }

  private legalEntityId(operation: OfflineOperationInput): string {
    const value = operation.payload.legalEntityId;
    if (typeof value !== 'string' || !value) throw new BadRequestException('Offline payload legalEntityId is required');
    return value;
  }
  private legalEntityIdOrNull(operation: OfflineOperationInput): string | null {
    const value = operation.payload.legalEntityId;
    return typeof value === 'string' && value ? value : null;
  }
  private async existing(operation: OfflineOperationInput): Promise<OfflineOperationResult | null> {
    const legalEntityId = this.legalEntityId(operation);
    const { rows } = await this.db.query<Row>(
      'SELECT * FROM offline_operations WHERE legal_entity_id=$3 AND (operation_id=$1 OR idempotency_key=$2) LIMIT 1',
      [operation.operationId, operation.idempotencyKey, legalEntityId]);
    if (!rows[0]) return null;
    const r = rows[0];
    const storedStatus = String(r.status);
    const status = storedStatus === 'conflict' || storedStatus === 'failed' ? storedStatus : 'duplicate';
    return { operationId: String(r.operation_id), idempotencyKey: String(r.idempotency_key), status,
      entityId: r.entity_id ? String(r.entity_id) : null, conflictId: r.conflict_id ? String(r.conflict_id) : null,
      message: String(r.message || 'Operation already processed; stored result returned'), result: parseJson(r.result) };
  }

  private async record(client: Queryable, operation: OfflineOperationInput, actor: Actor,
    status: string, entityId: string | null, conflictId: string | null, message: string, result: unknown): Promise<void> {
    await client.query(`
      INSERT INTO offline_operations
      (operation_id,legal_entity_id,idempotency_key,operation_type,actor_id,payload,base_version,status,entity_id,conflict_id,result,message,client_created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [operation.operationId,this.legalEntityIdOrNull(operation),operation.idempotencyKey,operation.type,actor.id,JSON.stringify(operation.payload),
       operation.baseVersion ?? null,status,entityId,conflictId,result ? JSON.stringify(result) : null,message,operation.clientCreatedAt]);
  }

  private async syncOne(operation: OfflineOperationInput, actor: Actor): Promise<OfflineOperationResult> {
    try {
      const duplicate = await this.existing(operation);
      if (duplicate) return duplicate;
      return await this.db.transaction(async (client) => {
        let entity: { id: string };
        if (operation.type === 'project.create') entity = await this.projects.createProject(operation.payload as never, actor, client);
        else if (operation.type === 'site.create') entity = await this.projects.createSite(operation.payload as never, actor, client);
        else if (operation.type === 'project.update') {
          const id = String(operation.payload.id ?? '');
          entity = await this.projects.updateProject(id, { ...(operation.payload as object), expectedVersion: operation.baseVersion } as never, actor, client);
        } else if (operation.type === 'site.update') {
          const id = String(operation.payload.id ?? '');
          entity = await this.projects.updateSite(id, { ...(operation.payload as object), expectedVersion: operation.baseVersion } as never, actor, client);
        } else throw new BadRequestException(`Unsupported operation ${operation.type}`);
        await this.record(client, operation, actor, 'synced', entity.id, null, 'Synced', entity);
        return { operationId: operation.operationId, idempotencyKey: operation.idempotencyKey, status: 'synced' as const,
          entityId: entity.id, conflictId: null, message: 'Synced', result: entity };
      });
    } catch (error) {
      if (error instanceof ConflictException) {
        const response = error.getResponse() as { serverVersion?: number; serverSnapshot?: Record<string, unknown> };
        const entityType = operation.type.startsWith('project.') ? 'project' : 'site';
        const entityId = String(operation.payload.id ?? '');
        const conflictId = randomUUID();
        try {
          await this.db.transaction(async (client) => {
          await this.record(client, operation, actor, 'conflict', entityId || null, conflictId, 'Version conflict', response.serverSnapshot ?? null);
          await client.query(`
            INSERT INTO sync_conflicts
            (id,legal_entity_id,operation_id,entity_type,entity_id,base_version,server_version,client_payload,server_snapshot)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [conflictId,this.legalEntityId(operation),operation.operationId,entityType,entityId,operation.baseVersion ?? 0,response.serverVersion ?? 0,
             JSON.stringify(operation.payload),JSON.stringify(response.serverSnapshot ?? {})]);
          });
        } catch (recordError) {
          if (this.isUniqueViolation(recordError)) {
            const raced = await this.existing(operation);
            if (raced) return raced;
          }
          return this.recordFailure(operation, actor, recordError);
        }
        return { operationId: operation.operationId, idempotencyKey: operation.idempotencyKey, status: 'conflict',
          entityId, conflictId, message: 'Version conflict requires resolution', result: response.serverSnapshot ?? null };
      }
      if (this.isUniqueViolation(error)) {
        const raced = await this.existing(operation);
        if (raced) return raced;
      }
      return this.recordFailure(operation, actor, error);
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const candidate = error as { code?: unknown; cause?: unknown };
    return candidate.code === '23505' || this.isUniqueViolation(candidate.cause);
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error && error.message) return error.message.slice(0, 500);
    return 'Operation failed';
  }

  private async recordFailure(
    operation: OfflineOperationInput,
    actor: Actor,
    error: unknown,
  ): Promise<OfflineOperationResult> {
    const message = this.errorMessage(error);
    const payloadId = typeof operation.payload.id === 'string' ? operation.payload.id : null;
    try {
      await this.db.transaction(async (client) => {
        await this.record(client, operation, actor, 'failed', payloadId, null, message, null);
      });
    } catch (recordError) {
      if (this.isUniqueViolation(recordError)) {
        const raced = await this.existing(operation);
        if (raced) return raced;
      }
      // Even if recording the failure itself fails, return a per-operation
      // result so one bad operation never stops the rest of the batch.
    }
    return {
      operationId: operation.operationId,
      idempotencyKey: operation.idempotencyKey,
      status: 'failed',
      entityId: payloadId,
      conflictId: null,
      message,
      result: null,
    };
  }

  async listConflicts(legalEntityId: string, status = 'open'): Promise<SyncConflict[]> {
    const { rows } = await this.db.query<Row>('SELECT * FROM sync_conflicts WHERE legal_entity_id=$1 AND status=$2 ORDER BY created_at DESC', [legalEntityId, status]);
    return rows.map(r => ({ id: String(r.id), operationId: String(r.operation_id), entityType: r.entity_type as 'project'|'site',
      entityId: String(r.entity_id), baseVersion: Number(r.base_version), serverVersion: Number(r.server_version),
      clientPayload: parseJson(r.client_payload) as Record<string, unknown>,
      serverSnapshot: parseJson(r.server_snapshot) as Record<string, unknown>,
      status: r.status as SyncConflict['status'],
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      resolvedAt: r.resolved_at ? (r.resolved_at instanceof Date ? r.resolved_at.toISOString() : String(r.resolved_at)) : null }));
  }

  async resolveConflict(id: string, legalEntityId: string, resolution: 'keep_server' | 'apply_client', actor: Actor): Promise<SyncConflict> {
    const { rows } = await this.db.query<Row>('SELECT * FROM sync_conflicts WHERE id=$1 AND legal_entity_id=$2', [id, legalEntityId]);
    if (!rows[0]) throw new NotFoundException('Conflict not found');
    const conflict = (await this.listConflicts(legalEntityId, String(rows[0].status))).find(c => c.id === id)!;
    if (conflict.status !== 'open') return conflict;
    if (resolution === 'apply_client') {
      const current = conflict.entityType === 'project'
        ? await this.projects.getProject(conflict.entityId, legalEntityId)
        : await this.projects.getSite(conflict.entityId, legalEntityId);
      if (conflict.entityType === 'project') {
        await this.projects.updateProject(conflict.entityId, { ...(conflict.clientPayload as object), legalEntityId, expectedVersion: current.version } as never, actor);
      } else {
        await this.projects.updateSite(conflict.entityId, { ...(conflict.clientPayload as object), legalEntityId, expectedVersion: current.version } as never, actor);
      }
    }
    const status = resolution === 'keep_server' ? 'resolved_keep_server' : 'resolved_apply_client';
    await this.db.query('UPDATE sync_conflicts SET status=$2,resolved_by=$3,resolved_at=now() WHERE id=$1 AND legal_entity_id=$4', [id,status,actor.id,legalEntityId]);
    return (await this.listConflicts(legalEntityId, status)).find(c => c.id === id)!;
  }
}
