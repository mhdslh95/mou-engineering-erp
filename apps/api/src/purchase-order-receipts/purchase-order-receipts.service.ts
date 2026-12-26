import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { NumberingRepository } from '../numbering/numbering.repository';

type Row = Record<string, unknown>;
@Injectable() export class PurchaseOrderReceiptsService {
  constructor(private readonly db: DatabaseService, private readonly numbering: NumberingRepository) {}
  private map(r: Row) {
    return { id: String(r.id), legalEntityId: String(r.legal_entity_id), purchaseOrderId: String(r.purchase_order_id),
      documentNumber: r.document_number ? String(r.document_number) : null,
      receivedOn: r.received_on instanceof Date ? r.received_on.toISOString().slice(0, 10) : String(r.received_on).slice(0, 10),
      notes: r.notes ? String(r.notes) : null, status: String(r.status), createdBy: String(r.created_by) };
  }
  private async audit(actor: Actor, entity: string, action: string, id: string, after: unknown, c: Queryable) {
    await c.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
      VALUES($1,$2,$3,$4,$5,'purchase_order_receipt',$6,NULL,$7)`,
      [randomUUID(), entity, actor.id, actor.role, action, id, JSON.stringify(after)]);
  }
  async list(entity: string, purchaseOrderId?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM purchase_order_receipts WHERE legal_entity_id=$1::uuid
         AND ($2::uuid IS NULL OR purchase_order_id=$2::uuid) ORDER BY created_at DESC LIMIT 500`,
      [entity, purchaseOrderId ?? null]);
    return rows.map(r => this.map(r));
  }
  async get(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM purchase_order_receipts WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    if (!rows[0]) return null;
    const { rows: lines } = await (c ?? this.db).query<Row>(
      `SELECT rl.*, pol.description, pol.unit_price FROM purchase_order_receipt_lines rl
       JOIN purchase_order_lines pol ON pol.id=rl.purchase_order_line_id
       WHERE rl.receipt_id=$1::uuid ORDER BY rl.line_no`, [id]);
    return { ...this.map(rows[0]), lines: lines.map(r => ({ lineNo: Number(r.line_no),
      purchaseOrderLineId: String(r.purchase_order_line_id), description: String(r.description),
      quantity: Number(r.quantity), unitPrice: Number(r.unit_price),
      lineTotal: Math.round(Number(r.quantity) * Number(r.unit_price) * 10000) / 10000 })) };
  }
  async create(input: { legalEntityId: string; purchaseOrderId: string; receivedOn: string; notes?: string | null; lines?: { purchaseOrderLineId: string; quantity: number }[] }, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows: orders } = await c.query<Row>(
        'SELECT * FROM purchase_orders WHERE id=$1::uuid AND legal_entity_id=$2::uuid FOR UPDATE', [input.purchaseOrderId, input.legalEntityId]);
      if (!orders[0]) throw new NotFoundException('Purchase order not found for legal entity');
      if (String(orders[0].status) !== 'issued') {
        throw new ConflictException(`Only an issued purchase order can be received; this one is ${String(orders[0].status)}`);
      }
      const { rows: orderLines } = await c.query<Row>(
        'SELECT * FROM purchase_order_lines WHERE purchase_order_id=$1::uuid ORDER BY line_no', [input.purchaseOrderId]);
      const { rows: history } = await c.query<Row>(
        `SELECT rl.purchase_order_line_id, COALESCE(SUM(rl.quantity),0) AS received
         FROM purchase_order_receipt_lines rl
         JOIN purchase_order_receipts r ON r.id=rl.receipt_id
         WHERE r.purchase_order_id=$1::uuid AND r.status='received'
         GROUP BY rl.purchase_order_line_id`, [input.purchaseOrderId]);
      const receivedByLine = new Map(history.map(r => [String(r.purchase_order_line_id), Number(r.received)]));
      const requested = new Map<string, number>();
      for (const line of input.lines ?? []) {
        if (!(line.quantity > 0)) throw new BadRequestException('Receipt line quantity must be greater than zero');
        requested.set(line.purchaseOrderLineId, (requested.get(line.purchaseOrderLineId) ?? 0) + line.quantity);
      }
      const partial = requested.size > 0;
      const toReceive = orderLines.map(line => ({
        line,
        quantity: partial ? (requested.get(String(line.id)) ?? 0) : Number(line.quantity) - (receivedByLine.get(String(line.id)) ?? 0),
      })).filter(entry => entry.quantity > 0);
      if (partial) {
        for (const lineId of requested.keys()) {
          if (!orderLines.some(line => String(line.id) === lineId)) {
            throw new BadRequestException(`Receipt line ${lineId} does not belong to this purchase order`);
          }
        }
      }
      if (toReceive.length === 0) throw new ConflictException('This purchase order is already fully received');
      for (const { line, quantity } of toReceive) {
        const already = receivedByLine.get(String(line.id)) ?? 0;
        if (already + quantity > Number(line.quantity)) {
          throw new ConflictException(`Receipt exceeds ordered quantity on line ${Number(line.line_no)}: ordered ${Number(line.quantity)}, already received ${already}, requested ${quantity}`);
        }
      }
      let documentNumber: string | null = null;
      await this.numbering.ensureDefaults(input.legalEntityId, c);
      const { rows: rules } = await c.query<Row>(
        `SELECT id FROM numbering_rules WHERE legal_entity_id=$1::uuid AND document_type='purchase_order_receipt' AND status='active'
         ORDER BY created_at ASC LIMIT 1`, [input.legalEntityId]);
      if (rules[0]) {
        const generated = await this.numbering.generate(String(rules[0].id), input.legalEntityId, c);
        documentNumber = generated?.formatted ?? null;
      }
      const id = randomUUID();
      const { rows } = await c.query<Row>(
        `INSERT INTO purchase_order_receipts(id,legal_entity_id,purchase_order_id,document_number,received_on,notes,status,created_by)
         VALUES($1,$2,$3,$4,$5,$6,'received',$7) RETURNING *`,
        [id, input.legalEntityId, input.purchaseOrderId, documentNumber, input.receivedOn, input.notes ?? null, actor.id]);
      for (const { line, quantity } of toReceive) {
        await c.query(`INSERT INTO purchase_order_receipt_lines(id,legal_entity_id,receipt_id,line_no,purchase_order_line_id,quantity)
          VALUES($1,$2,$3,$4,$5,$6)`,
          [randomUUID(), input.legalEntityId, id, Number(line.line_no), String(line.id), quantity]);
      }
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'purchase_order.received', id,
        { ...created, lineCount: toReceive.length, partial }, c);
      return this.get(id, input.legalEntityId, c);
    });
  }
  async cancel(id: string, entity: string, reason: string, actor: Actor) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Receipt not found for legal entity');
      if (before.status !== 'received') throw new ConflictException(`Receipt is already ${before.status}`);
      const { rows } = await c.query<Row>(
        `UPDATE purchase_order_receipts SET status='cancelled' WHERE id=$1::uuid AND legal_entity_id=$2::uuid RETURNING *`, [id, entity]);
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, 'purchase_order.receipt_cancelled', id, { ...updated, reason }, c);
      return updated;
    });
  }
}
