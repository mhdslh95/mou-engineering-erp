import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityService } from '../authority/authority.service';
import { NumberingRepository } from '../numbering/numbering.repository';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
export interface PurchaseOrderLineInput { description: string; quantity: number; unitPrice: number; unitId?: string | null; catalogItemId?: string | null; }
export interface CreatePurchaseOrderInput { legalEntityId: string; purchaseRequestId: string; supplierPartyId: string; currency: string; total: number; notes?: string | null; lines?: PurchaseOrderLineInput[]; }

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
  private validateLines(lines: PurchaseOrderLineInput[]): number {
    let total = 0;
    for (const line of lines) {
      if (!line.description?.trim()) throw new BadRequestException('Line description is required');
      if (!(line.quantity > 0)) throw new BadRequestException('Line quantity must be greater than zero');
      if (!(line.unitPrice >= 0)) throw new BadRequestException('Line unit price must not be negative');
      total += Math.round(line.quantity * line.unitPrice * 10000) / 10000;
    }
    return Math.round(total * 10000) / 10000;
  }
  private async insertLines(c: Queryable, entity: string, orderId: string, lines: PurchaseOrderLineInput[]) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      await c.query(`INSERT INTO purchase_order_lines(id,legal_entity_id,purchase_order_id,line_no,catalog_item_id,description,unit_id,quantity,unit_price)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [randomUUID(), entity, orderId, i + 1, line.catalogItemId ?? null, line.description, line.unitId ?? null, line.quantity, line.unitPrice]);
    }
  }
  private mapLine(r: Row) {
    return { id: String(r.id), lineNo: Number(r.line_no), catalogItemId: r.catalog_item_id ? String(r.catalog_item_id) : null,
      description: String(r.description), unitId: r.unit_id ? String(r.unit_id) : null,
      quantity: Number(r.quantity), unitPrice: Number(r.unit_price), lineTotal: Number(r.line_total) };
  }
  async get(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM purchase_orders WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    if (!rows[0]) return null;
    const { rows: lines } = await (c ?? this.db).query<Row>(
      'SELECT * FROM purchase_order_lines WHERE purchase_order_id=$1::uuid ORDER BY line_no ASC', [id]);
    const { rows: received } = await (c ?? this.db).query<Row>(
      `SELECT rl.purchase_order_line_id, COALESCE(SUM(rl.quantity),0) AS received_quantity
       FROM purchase_order_receipt_lines rl
       JOIN purchase_order_receipts r ON r.id=rl.receipt_id
       WHERE r.purchase_order_id=$1::uuid AND r.status='received'
       GROUP BY rl.purchase_order_line_id`, [id]);
    const receivedByLine = new Map(received.map(r => [String(r.purchase_order_line_id), Number(r.received_quantity)]));
    return { ...this.map(rows[0]), lines: lines.map(r => {
      const line = this.mapLine(r);
      const receivedQuantity = receivedByLine.get(line.id) ?? 0;
      return { ...line, receivedQuantity, remainingQuantity: Math.max(0, line.quantity - receivedQuantity) };
    }) };
  }
  async replaceLines(id: string, entity: string, lines: PurchaseOrderLineInput[], actor: Actor) {
    const total = this.validateLines(lines);
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Purchase order not found for legal entity');
      if (before.status !== 'draft') throw new ConflictException(`Lines can only be replaced on a draft purchase order; this one is ${before.status}`);
      await c.query('DELETE FROM purchase_order_lines WHERE purchase_order_id=$1::uuid', [id]);
      await this.insertLines(c, entity, id, lines);
      await c.query(`UPDATE purchase_orders SET total=$3, version=version+1, updated_at=now() WHERE id=$1::uuid AND legal_entity_id=$2::uuid`, [id, entity, total]);
      await this.audit(actor, entity, 'purchase_order.lines_replaced', id, { total, lineCount: lines.length }, c);
      return this.get(id, entity, c);
    });
  }
  async create(input: CreatePurchaseOrderInput, actor: Actor) {
    if (input.lines && input.lines.length > 0) input = { ...input, total: this.validateLines(input.lines) };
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
      await this.numbering.ensureDefaults(input.legalEntityId, c);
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
      if (input.lines && input.lines.length > 0) await this.insertLines(c, input.legalEntityId, id, input.lines);
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'purchase_order.created', id,
        { ...created, authorityLevel: evaluation.level, lineCount: input.lines?.length ?? 0 }, c);
      return { ...created, lines: (input.lines ?? []).map((line, i) => ({ id: '', lineNo: i + 1, catalogItemId: line.catalogItemId ?? null, description: line.description, unitId: line.unitId ?? null, quantity: line.quantity, unitPrice: line.unitPrice, lineTotal: Math.round(line.quantity * line.unitPrice * 10000) / 10000 })) };
    });
  }
  private async transition(id: string, entity: string, actor: Actor, from: string[], to: string, action: string) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Purchase order not found for legal entity');
      if (!from.includes(before.status)) {
        throw new ConflictException(`Cannot move a ${before.status} purchase order to ${to}; allowed from: ${from.join(', ')}`);
      }
      if (to === 'cancelled') {
        const reasons: string[] = [];
        const receipts = await c.query<{ document_number: string | null; id: string }>(
          `SELECT id, document_number FROM purchase_order_receipts WHERE purchase_order_id=$1::uuid AND status='received' LIMIT 1`, [id]);
        if (receipts.rows[0]) reasons.push(`This purchase order has an active goods receipt (${receipts.rows[0].document_number ?? receipts.rows[0].id}); cancel the receipt first`);
        const payments = await c.query<{ document_number: string | null; id: string }>(
          `SELECT id, document_number FROM payments WHERE purchase_order_id=$1::uuid AND status='recorded' LIMIT 1`, [id]);
        if (payments.rows[0]) reasons.push(`This purchase order has recorded payments (${payments.rows[0].document_number ?? payments.rows[0].id}); void them first`);
        const invoices = await c.query<{ document_number: string | null; id: string }>(
          `SELECT id, document_number FROM supplier_invoices WHERE purchase_order_id=$1::uuid AND status<>'void' LIMIT 1`, [id]);
        if (invoices.rows[0]) reasons.push(`This purchase order has a supplier invoice (${invoices.rows[0].document_number ?? invoices.rows[0].id}); void it first`);
        if (reasons.length > 0) throw new ConflictException(reasons.join('; '));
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
