import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityService } from '../authority/authority.service';
import { NumberingRepository } from '../numbering/numbering.repository';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
export interface CreatePurchaseOrderInput { legalEntityId: string; purchaseRequestId: string; supplierPartyId: string; currency: string; total: number; notes?: string | null; }

@Injectable() export class PurchaseOrdersService {
  constructor(private readonly db: DatabaseService, private readonly authority: AuthorityService, private readonly numbering: NumberingRepository) {}
  private map(r: Row) {
    return { id: String(r.id), legalEntityId: String(r.legal_entity_id),
      documentNumber: r.document_number ? String(r.document_number) : null,
      purchaseRequestId: String(r.purchase_request_id), supplierPartyId: String(r.supplier_party_id),
      currency: String(r.currency), total: Number(r.total), notes: r.notes ? String(r.notes) : null,
      status: String(r.status), createdBy: String(r.created_by), version: Number(r.version),
      createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) };
  }
  private async audit(actor: Actor, entity: string, action: string, id: string, after: unknown, c: Queryable) {
    await c.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
      VALUES($1,$2,$3,$4,$5,'purchase_order',$6,NULL,$7)`,
      [randomUUID(), entity, actor.id, actor.role, action, id, JSON.stringify(after)]);
  }
  async list(entity: string, status?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM purchase_orders WHERE legal_entity_id=$1::uuid AND ($2::text IS NULL OR status=$2)
       ORDER BY created_at DESC LIMIT 500`, [entity, status ?? null]);
    return rows.map(r => this.map(r));
  }
  async get(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM purchase_orders WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.map(rows[0]) : null;
  }
  async create(input: CreatePurchaseOrderInput, actor: Actor) {
    const { rows: requests } = await this.db.query<Row>(
      'SELECT * FROM purchase_requests WHERE id=$1::uuid AND legal_entity_id=$2::uuid',
      [input.purchaseRequestId, input.legalEntityId]);
    if (!requests[0]) throw new NotFoundException('Purchase request not found for legal entity');
    if (String(requests[0].status) !== 'approved') {
      throw new ConflictException(`Purchase order needs an approved purchase request; this one is ${String(requests[0].status)}`);
    }
    const { rows: existing } = await this.db.query<Row>(
      `SELECT id FROM purchase_orders WHERE purchase_request_id=$1::uuid AND legal_entity_id=$2::uuid AND status IN ('draft','issued') LIMIT 1`,
      [input.purchaseRequestId, input.legalEntityId]);
    if (existing[0]) throw new ConflictException('An active purchase order already exists for this purchase request');
    const evaluation = await this.authority.evaluate(actor, {
      legalEntityId: input.legalEntityId, operation: 'purchase.request',
      amount: input.total, currency: input.currency,
      projectId: requests[0].project_id ? String(requests[0].project_id) : null,
      siteId: requests[0].site_id ? String(requests[0].site_id) : null,
    });
    if (!evaluation.allowed) {
      throw new ForbiddenException(`Total ${input.total} ${input.currency} exceeds your authority limit (${evaluation.level}); approval at a higher level is required`);
    }
    return this.db.transaction(async (c) => {
      let documentNumber: string | null = null;
      const { rows: rules } = await c.query<Row>(
        `SELECT id FROM numbering_rules WHERE legal_entity_id=$1::uuid AND document_type='purchase_order' AND status='active'
         ORDER BY created_at ASC LIMIT 1`, [input.legalEntityId]);
      if (rules[0]) {
        const generated = await this.numbering.generate(String(rules[0].id), input.legalEntityId, c);
        documentNumber = generated?.formatted ?? null;
      }
      const id = randomUUID();
      const { rows } = await c.query<Row>(
        `INSERT INTO purchase_orders(id,legal_entity_id,document_number,purchase_request_id,supplier_party_id,currency,total,notes,status,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,'draft',$9) RETURNING *`,
        [id, input.legalEntityId, documentNumber, input.purchaseRequestId, input.supplierPartyId,
         input.currency.toUpperCase(), input.total, input.notes ?? null, actor.id]);
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'purchase_order.created', id,
        { ...created, authorityLevel: evaluation.level }, c);
      return created;
    });
  }
  private async transition(id: string, entity: string, actor: Actor, from: string[], to: string, action: string) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Purchase order not found for legal entity');
      if (!from.includes(before.status)) {
        throw new ConflictException(`Cannot move a ${before.status} purchase order to ${to}; allowed from: ${from.join(', ')}`);
      }
      const { rows } = await c.query<Row>(
        `UPDATE purchase_orders SET status=$3, version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND status=ANY($4::text[]) RETURNING *`,
        [id, entity, to, from]);
      if (!rows[0]) throw new ConflictException('Purchase order changed concurrently; reload and retry');
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, action, id, updated, c);
      return updated;
    });
  }
  issue(id: string, entity: string, actor: Actor) { return this.transition(id, entity, actor, ['draft'], 'issued', 'purchase_order.issued'); }
  cancel(id: string, entity: string, actor: Actor) { return this.transition(id, entity, actor, ['draft', 'issued'], 'cancelled', 'purchase_order.cancelled'); }
}
