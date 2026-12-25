import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityService } from '../authority/authority.service';
import { ApprovalWorkflowService } from '../workflow/approval.service';
import { NumberingRepository } from '../numbering/numbering.repository';
import type { CreatePurchaseRequestDto } from './purchase-requests.dto';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export interface PurchaseRequest {
  id: string; legalEntityId: string; documentNumber: string | null; requestedBy: string;
  costCenterId: string | null; projectId: string | null; siteId: string | null;
  supplierPartyId: string | null; description: string; amount: number; currency: string;
  requiredDate: string | null; status: string; workflowInstanceId: string | null;
  version: number; createdAt: string; updatedAt: string;
}

@Injectable()
export class PurchaseRequestsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly authority: AuthorityService,
    private readonly approvals: ApprovalWorkflowService,
    private readonly numbering: NumberingRepository,
  ) {}

  private map(r: Row): PurchaseRequest {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id),
      documentNumber: r.document_number ? String(r.document_number) : null,
      requestedBy: String(r.requested_by),
      costCenterId: r.cost_center_id ? String(r.cost_center_id) : null,
      projectId: r.project_id ? String(r.project_id) : null,
      siteId: r.site_id ? String(r.site_id) : null,
      supplierPartyId: r.supplier_party_id ? String(r.supplier_party_id) : null,
      description: String(r.description), amount: Number(r.amount), currency: String(r.currency),
      requiredDate: r.required_date ? iso(r.required_date).slice(0, 10) : null,
      status: String(r.status),
      workflowInstanceId: r.workflow_instance_id ? String(r.workflow_instance_id) : null,
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }

  private async audit(actor: Actor, entity: string, action: string, id: string, before: unknown, after: unknown, c: Queryable) {
    await c.query(
      `INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
       VALUES($1,$2,$3,$4,$5,'purchase_request',$6,$7,$8)`,
      [randomUUID(), entity, actor.id, actor.role, action, id,
       before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }

  private async validateRefs(input: CreatePurchaseRequestDto, c: Queryable) {
    const checks: [string, string | null | undefined, string][] = [
      ['cost_centers', input.costCenterId, 'Cost center'],
      ['projects', input.projectId, 'Project'],
      ['sites', input.siteId, 'Site'],
      ['parties', input.supplierPartyId, 'Supplier party'],
    ];
    for (const [table, id, label] of checks) {
      if (!id) continue;
      const { rows } = await c.query<Row>(
        `SELECT 1 AS ok FROM ${table} WHERE id=$1::uuid AND legal_entity_id=$2::uuid`, [id, input.legalEntityId]);
      if (!rows[0]) throw new BadRequestException(`${label} does not belong to the legal entity`);
    }
  }

  async create(input: CreatePurchaseRequestDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      await this.validateRefs(input, c);
      const id = randomUUID();
      const { rows } = await c.query<Row>(
        `INSERT INTO purchase_requests(id,legal_entity_id,requested_by,cost_center_id,project_id,site_id,
           supplier_party_id,description,amount,currency,required_date)
         VALUES($1,$2::uuid,$3,$4::uuid,$5::uuid,$6::uuid,$7::uuid,$8,$9::numeric,$10,$11::date) RETURNING *`,
        [id, input.legalEntityId, actor.id, input.costCenterId ?? null, input.projectId ?? null,
         input.siteId ?? null, input.supplierPartyId ?? null, input.description, input.amount,
         input.currency.toUpperCase(), input.requiredDate ?? null]);
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'purchase_request.created', id, null, created, c);
      return created;
    });
  }

  async list(entity: string, status?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM purchase_requests WHERE legal_entity_id=$1::uuid AND ($2::text IS NULL OR status=$2::text)
       ORDER BY created_at DESC LIMIT 200`, [entity, status ?? null]);
    return rows.map((r) => this.map(r));
  }

  async get(id: string, entity: string, c?: Queryable) {
    const client = c ?? this.db;
    const { rows } = await client.query<Row>(
      'SELECT * FROM purchase_requests WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.map(rows[0]) : null;
  }

  /**
   * Submit a draft (or returned) request: authority evaluation through the
   * existing engine, atomic document number from the numbering rules when a
   * rule exists, then a workflow instance of type purchase_request. The
   * decision outcome is written back by the workflow decision path.
   */
  async submit(id: string, entity: string, actor: Actor) {
    const request = await this.get(id, entity);
    if (!request) throw new NotFoundException('Purchase request not found for legal entity');
    if (request.status !== 'draft' && request.status !== 'returned') {
      throw new ConflictException(`Purchase request is already ${request.status}`);
    }
    const evaluation = await this.authority.evaluate(actor, {
      legalEntityId: entity, operation: 'purchase.request',
      amount: request.amount, currency: request.currency,
      projectId: request.projectId, siteId: request.siteId,
    });
    const { rows: definitions } = await this.db.query<Row>(
      `SELECT id FROM workflow_definitions
       WHERE legal_entity_id=$1::uuid AND document_type='purchase_request' AND status='active'
       ORDER BY created_at ASC LIMIT 1`, [entity]);
    if (!definitions[0]) {
      throw new BadRequestException('No active purchase_request workflow definition for this legal entity');
    }
    const instance = await this.approvals.start({
      legalEntityId: entity, workflowId: String(definitions[0].id),
      amount: request.amount, currency: request.currency,
    }, actor);
    return this.db.transaction(async (c) => {
      let documentNumber = request.documentNumber;
      if (!documentNumber) {
        await this.numbering.ensureDefaults(entity, c);
      const { rows: rules } = await c.query<Row>(
          `SELECT id FROM numbering_rules
           WHERE legal_entity_id=$1::uuid AND document_type='purchase_request' AND status='active'
             AND (project_id IS NULL OR project_id=$2::uuid)
           ORDER BY project_id NULLS LAST LIMIT 1`, [entity, request.projectId]);
        if (rules[0]) {
          const generated = await this.numbering.generate(String(rules[0].id), entity, c);
          documentNumber = generated?.formatted ?? null;
        }
      }
      const { rows } = await c.query<Row>(
        `UPDATE purchase_requests
         SET status='submitted', workflow_instance_id=$3::uuid,
             document_number=COALESCE(document_number,$4), version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND status IN ('draft','returned') RETURNING *`,
        [id, entity, instance.id, documentNumber]);
      if (!rows[0]) throw new ConflictException('Purchase request changed concurrently; reload and retry');
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, 'purchase_request.submitted', id, request,
        { ...updated, authorityLevel: evaluation.level, authorityAllowed: evaluation.allowed }, c);
      return updated;
    });
  }

  async cancel(id: string, entity: string, actor: Actor, reason?: string | null) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Purchase request not found for legal entity');
      const afterApproval = before.status === 'approved';
      if (before.status !== 'draft' && before.status !== 'returned' && !afterApproval) {
        throw new ConflictException(`Only a draft or returned purchase request can be cancelled; this one is ${before.status}`);
      }
      if (afterApproval) {
        const { rows: orders } = await c.query<Row>(
          `SELECT id FROM purchase_orders WHERE purchase_request_id=$1::uuid AND legal_entity_id=$2::uuid AND status IN ('draft','issued') LIMIT 1`,
          [id, entity]);
        if (orders[0]) {
          throw new ConflictException('Cancel the linked purchase order first; an active purchase order exists for this request');
        }
      }
      const { rows } = await c.query<Row>(
        `UPDATE purchase_requests SET status='cancelled', version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid RETURNING *`, [id, entity]);
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, afterApproval ? 'purchase_request.cancelled_after_approval' : 'purchase_request.cancelled', id, before,
        { ...updated, reason: reason ?? null, cancelledBy: actor.id, cancelledAt: new Date().toISOString() }, c);
      return updated;
    });
  }
  async withdraw(id: string, entity: string, reason: string, actor: Actor) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Purchase request not found for legal entity');
      if (before.status !== 'submitted') {
        throw new ConflictException(`Only a submitted purchase request can be withdrawn; this one is ${before.status}`);
      }
      if (before.workflowInstanceId) {
        await c.query(`UPDATE workflow_instances SET status='cancelled', version=version+1, updated_at=now()
          WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND status='running'`, [before.workflowInstanceId, entity]);
      }
      const { rows } = await c.query<Row>(
        `UPDATE purchase_requests SET status='cancelled', version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid RETURNING *`, [id, entity]);
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, 'purchase_request.withdrawn', id, before,
        { ...updated, reason, withdrawnBy: actor.id, withdrawnAt: new Date().toISOString() }, c);
      return updated;
    });
  }
}
