import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import type { CreateWorkflowDto, StartWorkflowDto, WorkflowDecisionDto } from './approval.dto';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export interface WorkflowStep {
  id: string; sequence: number; nameAr: string; nameEn: string; assigneeType: string; assigneeId: string;
  substituteActorId: string | null; minAmount: number | null; maxAmount: number | null;
  escalationAfterHours: number | null; escalationActorId: string | null;
}
export interface WorkflowDefinition {
  id: string; legalEntityId: string; code: string; nameAr: string; nameEn: string; documentType: string;
  status: string; version: number; steps: WorkflowStep[];
}
export interface WorkflowInstance {
  id: string; legalEntityId: string; workflowId: string; documentType: string; documentId: string | null;
  amount: number | null; currency: string | null; status: string; currentSequence: number;
  startedBy: string; version: number; createdAt: string; updatedAt: string;
}

@Injectable()
export class ApprovalWorkflowService {
  private readonly logger = new Logger(ApprovalWorkflowService.name);
  constructor(private readonly db: DatabaseService) {}

  private mapStep(r: Row): WorkflowStep {
    return {
      id: String(r.id), sequence: Number(r.sequence), nameAr: String(r.name_ar), nameEn: String(r.name_en),
      assigneeType: String(r.assignee_type), assigneeId: String(r.assignee_id),
      substituteActorId: r.substitute_actor_id ? String(r.substitute_actor_id) : null,
      minAmount: r.min_amount == null ? null : Number(r.min_amount),
      maxAmount: r.max_amount == null ? null : Number(r.max_amount),
      escalationAfterHours: r.escalation_after_hours == null ? null : Number(r.escalation_after_hours),
      escalationActorId: r.escalation_actor_id ? String(r.escalation_actor_id) : null,
    };
  }
  private mapInstance(r: Row): WorkflowInstance {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), workflowId: String(r.workflow_id),
      documentType: String(r.document_type), documentId: r.document_id ? String(r.document_id) : null,
      amount: r.amount == null ? null : Number(r.amount), currency: r.currency ? String(r.currency) : null,
      status: String(r.status), currentSequence: Number(r.current_sequence), startedBy: String(r.started_by),
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }

  private async audit(actor: Actor, entity: string, action: string, type: string, id: string, before: unknown, after: unknown, c: Queryable) {
    await c.query(
      `INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), entity, actor.id, actor.role, action, type, id, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }

  async createDefinition(input: CreateWorkflowDto, actor: Actor) {
    const sequences = input.steps.map((s) => s.sequence).sort((a, b) => a - b);
    if (new Set(sequences).size !== sequences.length) throw new BadRequestException('Step sequences must be unique');
    if (sequences.some((value, index) => value !== index + 1)) {
      throw new BadRequestException('Step sequences must be contiguous from 1 without gaps');
    }
    for (const step of input.steps) {
      if (step.minAmount != null && step.maxAmount != null && step.minAmount > step.maxAmount) {
        throw new BadRequestException(`Step ${step.sequence} has a minimum above its maximum`);
      }
    }
    return this.db.transaction(async (c) => {
      const id = randomUUID();
      try {
        await c.query(
          `INSERT INTO workflow_definitions(id,legal_entity_id,code,name_ar,name_en,document_type,created_by,updated_by)
           VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$7)`,
          [id, input.legalEntityId, input.code, input.nameAr, input.nameEn, input.documentType, actor.id]);
      } catch (error) {
        if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
          throw new ConflictException(`Workflow code already exists: ${input.code}`);
        }
        throw error;
      }
      for (const step of input.steps) {
        await c.query(
          `INSERT INTO workflow_steps(id,workflow_id,sequence,name_ar,name_en,assignee_type,assignee_id,substitute_actor_id,
             min_amount,max_amount,escalation_after_hours,escalation_actor_id)
           VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9::numeric,$10::numeric,$11::int,$12)`,
          [randomUUID(), id, step.sequence, step.nameAr, step.nameEn, step.assigneeType, step.assigneeId,
            step.substituteActorId ?? null, step.minAmount ?? null, step.maxAmount ?? null,
            step.escalationAfterHours ?? null, step.escalationActorId ?? null]);
      }
      const created = await this.getDefinition(id, input.legalEntityId, c);
      if (!created) throw new NotFoundException('Workflow could not be created');
      await this.audit(actor, input.legalEntityId, 'workflow.created', 'workflow_definition', id, null, created, c);
      return created;
    });
  }

  async listDefinitions(entity: string) {
    const { rows } = await this.db.query<Row>(
      "SELECT * FROM workflow_definitions WHERE legal_entity_id=$1::uuid AND status='active' ORDER BY code", [entity]);
    if (!rows.length) return [];
    const { rows: stepRows } = await this.db.query<Row>(
      `SELECT s.* FROM workflow_steps s JOIN workflow_definitions d ON d.id=s.workflow_id
       WHERE d.legal_entity_id=$1::uuid AND d.status='active' ORDER BY s.workflow_id, s.sequence`, [entity]);
    const byWorkflow = new Map<string, WorkflowStep[]>();
    for (const step of stepRows) {
      const key = String(step.workflow_id);
      const list = byWorkflow.get(key) ?? [];
      list.push(this.mapStep(step));
      byWorkflow.set(key, list);
    }
    return rows.map((row) => ({
      id: String(row.id), legalEntityId: String(row.legal_entity_id), code: String(row.code),
      nameAr: String(row.name_ar), nameEn: String(row.name_en), documentType: String(row.document_type),
      status: String(row.status), version: Number(row.version), steps: byWorkflow.get(String(row.id)) ?? [],
    }));
  }

  async getDefinition(id: string, entity: string, c?: Queryable): Promise<WorkflowDefinition | null> {
    const client = c ?? this.db;
    const { rows } = await client.query<Row>('SELECT * FROM workflow_definitions WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    const row = rows[0];
    if (!row) return null;
    const { rows: stepRows } = await client.query<Row>('SELECT * FROM workflow_steps WHERE workflow_id=$1::uuid ORDER BY sequence', [id]);
    return {
      id: String(row.id), legalEntityId: String(row.legal_entity_id), code: String(row.code),
      nameAr: String(row.name_ar), nameEn: String(row.name_en), documentType: String(row.document_type),
      status: String(row.status), version: Number(row.version), steps: stepRows.map((s) => this.mapStep(s)),
    };
  }

  async start(input: StartWorkflowDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const definition = await this.getDefinition(input.workflowId, input.legalEntityId, c);
      if (!definition || definition.status !== 'active') throw new NotFoundException('Workflow not found for legal entity');
      const first = definition.steps.reduce<WorkflowStep | null>((min, step) => (min === null || step.sequence < min.sequence ? step : min), null);
      if (!first) throw new BadRequestException('Workflow has no steps');
      if (input.documentId) {
        const { rows: docRows } = await c.query<Row>(
          'SELECT document_type FROM documents WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [input.documentId, input.legalEntityId]);
        if (!docRows[0]) throw new BadRequestException('Document does not belong to the legal entity');
        if (String(docRows[0].document_type) !== definition.documentType) {
          throw new BadRequestException('Document type does not match the workflow document type');
        }
      }
      const id = randomUUID();
      await c.query(
        `INSERT INTO workflow_instances(id,legal_entity_id,workflow_id,document_type,document_id,amount,currency,current_sequence,started_by)
         VALUES($1,$2::uuid,$3::uuid,$4,$5::uuid,$6::numeric,$7,$8::int,$9)`,
        [id, input.legalEntityId, input.workflowId, definition.documentType, input.documentId ?? null,
          input.amount ?? null, input.currency ? input.currency.toUpperCase() : null, first.sequence, actor.id]);
      await c.query(
        "INSERT INTO workflow_actions(id,instance_id,sequence,action,actor_id) VALUES($1,$2::uuid,$3::int,'start',$4)",
        [randomUUID(), id, first.sequence, actor.id]);
      const created = await this.getInstance(id, input.legalEntityId, c);
      if (!created) throw new NotFoundException('Workflow instance could not be created');
      await this.audit(actor, input.legalEntityId, 'workflow.started', 'workflow_instance', id, null, created, c);
      return created;
    });
  }

  async getInstance(id: string, entity: string, c?: Queryable) {
    const client = c ?? this.db;
    const { rows } = await client.query<Row>('SELECT * FROM workflow_instances WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    if (!rows[0]) return null;
    const { rows: actions } = await client.query<Row>(
      'SELECT sequence,action,actor_id,acting_for,reason,created_at FROM workflow_actions WHERE instance_id=$1::uuid ORDER BY created_at', [id]);
    return {
      ...this.mapInstance(rows[0]),
      history: actions.map((a) => ({
        sequence: Number(a.sequence), action: String(a.action), actorId: String(a.actor_id),
        actingFor: a.acting_for ? String(a.acting_for) : null, reason: a.reason ? String(a.reason) : null,
        at: iso(a.created_at),
      })),
    };
  }

  async listInstances(entity: string, status?: string) { await this.escalateDueTasks(entity);
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM workflow_instances WHERE legal_entity_id=$1::uuid AND ($2::text IS NULL OR status=$2::text)
       ORDER BY created_at DESC LIMIT 200`, [entity, status ?? null]);
    return rows.map((r) => this.mapInstance(r));
  }


  /** Pending requests the current actor can actually decide in this entity:
   *  running, current step assigned to the actor / their role / them as
   *  substitute, amount inside the step band, and not started by them
   *  (separation of requester and approver). Read-only; decide() re-checks
   *  every rule, so this list can never grant a decision the engine refuses. */
  async inbox(entity: string, actor: Actor) { await this.escalateDueTasks(entity);
    const { rows } = await this.db.query<Row>(
      `SELECT i.*, s.name_ar AS step_name_ar, s.name_en AS step_name_en,
              s.assignee_type, s.assignee_id
       FROM workflow_instances i
       JOIN workflow_steps s ON s.workflow_id=i.workflow_id AND s.sequence=i.current_sequence
       WHERE i.legal_entity_id=$1::uuid AND i.status='running' AND i.started_by<>$2
         AND (s.substitute_actor_id=$2
              OR (s.assignee_type='actor' AND s.assignee_id=$2)
              OR (s.assignee_type='role' AND EXISTS(
                    SELECT 1 FROM role_assignments a JOIN roles r ON r.id=a.role_id AND r.status='active'
                    WHERE a.legal_entity_id=i.legal_entity_id AND a.actor_id=$2 AND a.status='active' AND r.code=s.assignee_id)))
         AND (s.min_amount IS NULL OR (i.amount IS NOT NULL AND i.amount>=s.min_amount))
         AND (s.max_amount IS NULL OR (i.amount IS NOT NULL AND i.amount<=s.max_amount))
       ORDER BY i.created_at ASC LIMIT 200`, [entity, actor.id]);
    return rows.map((r) => ({
      ...this.mapInstance(r),
      stepNameAr: String(r.step_name_ar), stepNameEn: String(r.step_name_en),
      assigneeType: String(r.assignee_type), assigneeId: String(r.assignee_id),
    }));
  }

  /** Approve, reject, or return the current step. Reject and return require a written reason. */
  async decide(instanceId: string, input: WorkflowDecisionDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>('SELECT * FROM workflow_instances WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [instanceId, input.legalEntityId]);
      const instance = rows[0] ? this.mapInstance(rows[0]) : null;
      if (!instance) throw new NotFoundException('Workflow instance not found for legal entity');
      if (instance.status !== 'running') throw new ConflictException(`Workflow instance is already ${instance.status}`);
      if (input.action !== 'approve' && !input.reason) throw new BadRequestException('A written reason is required for reject and return');
      const definition = await this.getDefinition(instance.workflowId, instance.legalEntityId, c);
      if (!definition) throw new NotFoundException('Workflow definition not found');
      const step = definition.steps.find((s) => s.sequence === instance.currentSequence);
      if (!step) throw new ConflictException('Workflow has no step for the current sequence');
      const actingFor = actor.id === step.assigneeId ? null : step.substituteActorId === actor.id ? step.assigneeId : null;
      if (step.assigneeType === 'actor' && actor.id !== step.assigneeId && step.substituteActorId !== actor.id) {
        throw new ForbiddenException('This step is assigned to another actor');
      }
      if (step.assigneeType === 'role') {
        const { rows: roleRows } = await c.query<Row>(
          `SELECT 1 AS ok FROM role_assignments a JOIN roles r ON r.id=a.role_id AND r.status='active'
           WHERE a.legal_entity_id=$1::uuid AND a.actor_id=$2::text AND a.status='active' AND r.code=$3`,
          [instance.legalEntityId, actor.id, step.assigneeId]);
        if (!roleRows[0] && step.substituteActorId !== actor.id) throw new ForbiddenException('This step is assigned to another role');
      }
      let selfApproved = false;
      if (actor.id === instance.startedBy && input.action === 'approve') {
        const { rows: entityRows } = await c.query<Row>(
          'SELECT allow_self_approval FROM legal_entities WHERE id=$1::uuid', [instance.legalEntityId]);
        if (!entityRows[0] || entityRows[0].allow_self_approval !== true) {
          throw new ConflictException('The requester cannot approve their own request');
        }
        selfApproved = true;
      }
      const hasBand = step.minAmount != null || step.maxAmount != null;
      if (hasBand && instance.amount == null) throw new BadRequestException('This step has an amount band, so the request needs an amount');
      if (instance.amount != null) {
        if (step.minAmount != null && instance.amount < step.minAmount) throw new BadRequestException('Amount is below this step minimum');
        if (step.maxAmount != null && instance.amount > step.maxAmount) throw new BadRequestException('Amount exceeds this step maximum');
      }
      const higher = definition.steps.filter((s) => s.sequence > instance.currentSequence).map((s) => s.sequence).sort((a, b) => a - b);
      const nextSequence = higher.length ? higher[0] : instance.currentSequence;
      const isLastStep = higher.length === 0;
      const firstSequence = definition.steps.reduce((min, s) => (s.sequence < min ? s.sequence : min), definition.steps[0].sequence);
      let status = instance.status;
      let currentSequence = instance.currentSequence;
      if (input.action === 'approve') {
        if (isLastStep) { status = 'approved'; } else { currentSequence = nextSequence; }
      } else if (input.action === 'reject') { status = 'rejected'; }
      else { status = 'returned'; currentSequence = firstSequence; }
      const updated = await c.query(
        `UPDATE workflow_instances SET status=$2::text, current_sequence=$3::int, version=version+1, updated_at=now()
         WHERE id=$1::uuid AND version=$4::int`,
        [instanceId, status, currentSequence, instance.version]);
      if (updated.rowCount === 0) throw new ConflictException('Workflow instance changed concurrently; reload and retry');
      await c.query(
        'INSERT INTO workflow_actions(id,instance_id,sequence,action,actor_id,acting_for,reason) VALUES($1,$2::uuid,$3::int,$4,$5,$6,$7)',
        [randomUUID(), instanceId, instance.currentSequence, input.action, actor.id, actingFor, input.reason ?? null]);
      if (instance.documentType === 'purchase_request' && status !== 'running') {
        // Link the decision outcome back to the purchase request; the engine
        // above remains the only place approval rules live.
        await c.query(
          `UPDATE purchase_requests SET status=$2::text, version=version+1, updated_at=now()
           WHERE workflow_instance_id=$1::uuid`,
          [instanceId, status]);
      }
      const after = await this.getInstance(instanceId, instance.legalEntityId, c);
      if (!after) throw new NotFoundException('Workflow instance could not be loaded');
      await this.audit(actor, instance.legalEntityId, `workflow.${input.action}`, 'workflow_instance', instanceId, instance, after, c);
      if (selfApproved) {
        await this.audit(actor, instance.legalEntityId, 'workflow.self_approved', 'workflow_instance', instanceId, instance,
          { amount: instance.amount, currency: instance.currency, sequence: instance.currentSequence, selfApproved: true,
            reason: 'allow_self_approval enabled for legal entity' }, c);
      }
      return after;
    });
  }

  /** Lazy sweep before list reads; never blocks the read. */
  async escalateDueTasks(legalEntityId: string): Promise<void> {
    try { await this.escalateOverdue(new Date(), legalEntityId); }
    catch (error) { this.logger.warn(`escalation sweep failed: ${error instanceof Error ? error.message : String(error)}`); }
  }

  /**
   * Escalation sweep: notify the step's escalation actor once per request
   * per step when the current step has waited longer than
   * escalation_after_hours. Step age runs from the last workflow action on
   * the current sequence, or the instance updated_at when there is none.
   * Deduplication and concurrency safety come from the unique constraint on
   * workflow_escalations(instance_id, sequence): only the sweep that inserts
   * the row notifies and audits. No authority rule or decision changes.
   */
  async escalateOverdue(now = new Date(), legalEntityId?: string): Promise<number> {
    const { rows } = await this.db.query<Row>(
      `SELECT i.*, s.escalation_after_hours, s.escalation_actor_id,
              COALESCE((SELECT MAX(a.created_at) FROM workflow_actions a
                        WHERE a.instance_id=i.id AND a.sequence=i.current_sequence),
                       i.updated_at) AS step_since
       FROM workflow_instances i
       JOIN workflow_steps s ON s.workflow_id=i.workflow_id AND s.sequence=i.current_sequence
       WHERE i.status='running' AND s.escalation_after_hours IS NOT NULL AND ($1::uuid IS NULL OR i.legal_entity_id=$1::uuid)
       ORDER BY i.created_at ASC LIMIT 100`, [legalEntityId ?? null]);
    let escalated = 0;
    for (const row of rows) {
      const instance = this.mapInstance(row);
      const afterHours = Number(row.escalation_after_hours);
      const stepSince = row.step_since instanceof Date ? row.step_since : new Date(String(row.step_since));
      const overdueMs = now.getTime() - stepSince.getTime() - afterHours * 3600000;
      if (overdueMs <= 0) continue;
      const escalationActorId = row.escalation_actor_id ? String(row.escalation_actor_id) : '';
      if (!escalationActorId) {
        this.logger.warn(`workflow instance ${instance.id} step ${instance.currentSequence} is overdue but has no escalation_actor_id; left untouched`);
        continue;
      }
      const overdueHours = Math.floor(overdueMs / 3600000);
      const inserted = await this.db.transaction(async (c) => {
        const { rows: claim } = await c.query<Row>(
          `INSERT INTO workflow_escalations(id,instance_id,sequence,escalation_actor_id)
           VALUES($1,$2::uuid,$3::int,$4) ON CONFLICT (instance_id, sequence) DO NOTHING RETURNING id`,
          [randomUUID(), instance.id, instance.currentSequence, escalationActorId]);
        if (!claim[0]) return false;
        await c.query(
          'INSERT INTO notifications(id,legal_entity_id,recipient_id,task_id,type,title,body) VALUES($1,$2::uuid,$3,NULL,$4,$5,$6)',
          [randomUUID(), instance.legalEntityId, escalationActorId, 'workflow.escalated',
           'تصعيد: طلب موافقة متأخر',
           `${instance.documentType} · ${instance.amount != null ? `${instance.amount} ${instance.currency ?? ''}` : 'من غير مبلغ'} · الطالب ${instance.startedBy} · متأخر ${overdueHours} ساعة عن حد التصعيد`]);
        await this.audit({ id: 'system', role: 'system' }, instance.legalEntityId,
          'workflow.escalated', 'workflow_instance', instance.id, null,
          { sequence: instance.currentSequence, escalationActorId, overdueHours }, c);
        return true;
      });
      if (inserted) escalated += 1;
    }
    return escalated;
  }
}
