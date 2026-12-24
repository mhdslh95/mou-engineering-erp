import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityService } from '../authority/authority.service';
import { NumberingRepository } from '../numbering/numbering.repository';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
export interface CreatePaymentInput { legalEntityId: string; purchaseOrderId: string; amount: number; currency: string; paidOn: string; method: string; reference?: string | null; }

@Injectable() export class PaymentsService {
  constructor(private readonly db: DatabaseService, private readonly authority: AuthorityService, private readonly numbering: NumberingRepository) {}
  private map(r: Row) {
    return { id: String(r.id), legalEntityId: String(r.legal_entity_id),
      documentNumber: r.document_number ? String(r.document_number) : null,
      purchaseOrderId: String(r.purchase_order_id), amount: Number(r.amount), currency: String(r.currency),
      paidOn: iso(r.paid_on).slice(0, 10), method: String(r.method),
      reference: r.reference ? String(r.reference) : null, status: String(r.status),
      voidReason: r.void_reason ? String(r.void_reason) : null, createdBy: String(r.created_by),
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) };
  }
  private async audit(actor: Actor, entity: string, action: string, id: string, after: unknown, c: Queryable) {
    await c.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
      VALUES($1,$2,$3,$4,$5,'payment',$6,NULL,$7)`,
      [randomUUID(), entity, actor.id, actor.role, action, id, JSON.stringify(after)]);
  }
  async list(entity: string, purchaseOrderId?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM payments WHERE legal_entity_id=$1::uuid AND ($2::uuid IS NULL OR purchase_order_id=$2::uuid)
       ORDER BY created_at DESC LIMIT 500`, [entity, purchaseOrderId ?? null]);
    return rows.map(r => this.map(r));
  }
  async get(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM payments WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.map(rows[0]) : null;
  }
  async create(input: CreatePaymentInput, actor: Actor) {
    const { rows: orders } = await this.db.query<Row>(
      'SELECT * FROM purchase_orders WHERE id=$1::uuid AND legal_entity_id=$2::uuid',
      [input.purchaseOrderId, input.legalEntityId]);
    if (!orders[0]) throw new NotFoundException('Purchase order not found for legal entity');
    if (String(orders[0].status) !== 'issued') {
      throw new ConflictException(`Payments need an issued purchase order; this one is ${String(orders[0].status)}`);
    }
    const { rows: paid } = await this.db.query<Row>(
      `SELECT COALESCE(SUM(amount),0) AS total FROM payments
       WHERE purchase_order_id=$1::uuid AND legal_entity_id=$2::uuid AND status='recorded'`,
      [input.purchaseOrderId, input.legalEntityId]);
    const remaining = Number(orders[0].total) - Number(paid[0].total);
    if (input.amount > remaining) {
      throw new ConflictException(`Amount ${input.amount} exceeds the remaining ${remaining} on this purchase order`);
    }
    const evaluation = await this.authority.evaluate(actor, {
      legalEntityId: input.legalEntityId, operation: 'purchase.request',
      amount: input.amount, currency: input.currency,
    });
    if (!evaluation.allowed) {
      throw new ForbiddenException(`Amount ${input.amount} ${input.currency} exceeds your authority limit (${evaluation.level}); approval at a higher level is required`);
    }
    return this.db.transaction(async (c) => {
      let documentNumber: string | null = null;
      const { rows: rules } = await c.query<Row>(
        `SELECT id FROM numbering_rules WHERE legal_entity_id=$1::uuid AND document_type='payment' AND status='active'
         ORDER BY created_at ASC LIMIT 1`, [input.legalEntityId]);
      if (rules[0]) {
        const generated = await this.numbering.generate(String(rules[0].id), input.legalEntityId, c);
        documentNumber = generated?.formatted ?? null;
      }
      const id = randomUUID();
      const { rows } = await c.query<Row>(
        `INSERT INTO payments(id,legal_entity_id,document_number,purchase_order_id,amount,currency,paid_on,method,reference,status,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'recorded',$10) RETURNING *`,
        [id, input.legalEntityId, documentNumber, input.purchaseOrderId, input.amount,
         input.currency.toUpperCase(), input.paidOn, input.method, input.reference ?? null, actor.id]);
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'payment.recorded', id,
        { ...created, authorityLevel: evaluation.level, remainingAfter: remaining - input.amount }, c);
      return created;
    });
  }
  async void(id: string, entity: string, reason: string, actor: Actor) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Payment not found for legal entity');
      if (before.status === 'void') throw new ConflictException('Payment is already void');
      const { rows } = await c.query<Row>(
        `UPDATE payments SET status='void', void_reason=$3, version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND status='recorded' RETURNING *`,
        [id, entity, reason]);
      if (!rows[0]) throw new ConflictException('Payment changed concurrently; reload and retry');
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, 'payment.voided', id, updated, c);
      return updated;
    });
  }
}
