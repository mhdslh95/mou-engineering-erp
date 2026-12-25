import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import { AuthorityService } from '../authority/authority.service';
import { NumberingRepository } from '../numbering/numbering.repository';

type Row = Record<string, unknown>;
const INVOICE_MATCH_TOLERANCE = 0;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
export interface CreateSupplierInvoiceInput { legalEntityId: string; purchaseOrderId: string; supplierInvoiceNumber: string; invoiceDate: string; dueDate?: string | null; amount: number; currency: string; notes?: string | null; }

@Injectable() export class SupplierInvoicesService {
  constructor(private readonly db: DatabaseService, private readonly authority: AuthorityService, private readonly numbering: NumberingRepository) {}
  private map(r: Row) {
    return { id: String(r.id), legalEntityId: String(r.legal_entity_id),
      documentNumber: r.document_number ? String(r.document_number) : null,
      purchaseOrderId: String(r.purchase_order_id), supplierInvoiceNumber: String(r.supplier_invoice_number),
      invoiceDate: iso(r.invoice_date).slice(0, 10), dueDate: r.due_date ? iso(r.due_date).slice(0, 10) : null,
      amount: Number(r.amount), currency: String(r.currency), notes: r.notes ? String(r.notes) : null,
      status: String(r.status), voidReason: r.void_reason ? String(r.void_reason) : null,
      createdBy: String(r.created_by), version: Number(r.version),
      createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), receivedValue: r.received_value == null ? null : Number(r.received_value) };
  }
  private async audit(actor: Actor, entity: string, action: string, id: string, after: unknown, c: Queryable) {
    await c.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
      VALUES($1,$2,$3,$4,$5,'supplier_invoice',$6,NULL,$7)`,
      [randomUUID(), entity, actor.id, actor.role, action, id, JSON.stringify(after)]);
  }
  private async receivedValue(c: Queryable, purchaseOrderId: string, entity: string) {
    const { rows } = await c.query<Row>(
      `SELECT COUNT(DISTINCT r.id) AS receipts,
              COALESCE(SUM(rl.quantity * pol.unit_price),0) AS value
       FROM purchase_order_receipts r
       LEFT JOIN purchase_order_receipt_lines rl ON rl.receipt_id=r.id
       LEFT JOIN purchase_order_lines pol ON pol.id=rl.purchase_order_line_id
       WHERE r.purchase_order_id=$1::uuid AND r.legal_entity_id=$2::uuid AND r.status='received'`,
      [purchaseOrderId, entity]);
    const row = rows[0] ?? { receipts: 0, value: 0 };
    return { receipts: Number(row.receipts), value: Number(row.value) };
  }
  private async assertThreeWayMatch(c: Queryable, purchaseOrderId: string, entity: string, amount: number, orderNumber: string) {
    const received = await this.receivedValue(c, purchaseOrderId, entity);
    if (received.receipts === 0) {
      throw new ConflictException(`Purchase order ${orderNumber} has no goods receipt yet; receive the goods before invoicing`);
    }
    if (amount > received.value + INVOICE_MATCH_TOLERANCE) {
      throw new ConflictException(`Invoice amount ${amount} exceeds the received value ${received.value} on purchase order ${orderNumber}`);
    }
    return received.value;
  }
  async list(entity: string, purchaseOrderId?: string, status?: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM supplier_invoices WHERE legal_entity_id=$1::uuid
         AND ($2::uuid IS NULL OR purchase_order_id=$2::uuid)
         AND ($3::text IS NULL OR status=$3)
       ORDER BY created_at DESC LIMIT 500`, [entity, purchaseOrderId ?? null, status ?? null]);
    return rows.map(r => this.map(r));
  }
  async get(id: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT * FROM supplier_invoices WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [id, entity]);
    return rows[0] ? this.map(rows[0]) : null;
  }
  async create(input: CreateSupplierInvoiceInput, actor: Actor) {
    const { rows: orders } = await this.db.query<Row>(
      'SELECT * FROM purchase_orders WHERE id=$1::uuid AND legal_entity_id=$2::uuid',
      [input.purchaseOrderId, input.legalEntityId]);
    if (!orders[0]) throw new NotFoundException('Purchase order not found for legal entity');
    if (String(orders[0].status) !== 'issued') {
      throw new ConflictException(`Supplier invoices need an issued purchase order; this one is ${String(orders[0].status)}`);
    }
    const { rows: duplicates } = await this.db.query<Row>(
      'SELECT id FROM supplier_invoices WHERE legal_entity_id=$1::uuid AND supplier_invoice_number=$2 LIMIT 1',
      [input.legalEntityId, input.supplierInvoiceNumber]);
    if (duplicates[0]) throw new ConflictException(`Supplier invoice number ${input.supplierInvoiceNumber} already exists for this legal entity`);
    const { rows: invoiced } = await this.db.query<Row>(
      `SELECT COALESCE(SUM(amount),0) AS total FROM supplier_invoices
       WHERE purchase_order_id=$1::uuid AND legal_entity_id=$2::uuid AND status <> 'void'`,
      [input.purchaseOrderId, input.legalEntityId]);
    const remaining = Number(orders[0].total) - Number(invoiced[0].total);
    if (input.amount > remaining) {
      throw new ConflictException(`Amount ${input.amount} exceeds the uninvoiced remaining ${remaining} on this purchase order`);
    }
    const evaluation = await this.authority.evaluate(actor, {
      legalEntityId: input.legalEntityId, operation: 'purchase.request',
      amount: input.amount, currency: input.currency,
    });
    if (!evaluation.allowed) {
      throw new ForbiddenException(`Amount ${input.amount} ${input.currency} exceeds your authority limit (${evaluation.level}); approval at a higher level is required`);
    }
    return this.db.transaction(async (c) => {
      const receivedValue = await this.assertThreeWayMatch(c, input.purchaseOrderId, input.legalEntityId, input.amount, String(orders[0].document_number ?? input.purchaseOrderId));
      let documentNumber: string | null = null;
      const { rows: rules } = await c.query<Row>(
        `SELECT id FROM numbering_rules WHERE legal_entity_id=$1::uuid AND document_type='supplier_invoice' AND status='active'
         ORDER BY created_at ASC LIMIT 1`, [input.legalEntityId]);
      if (rules[0]) {
        const generated = await this.numbering.generate(String(rules[0].id), input.legalEntityId, c);
        documentNumber = generated?.formatted ?? null;
      }
      const id = randomUUID();
      const { rows } = await c.query<Row>(
        `INSERT INTO supplier_invoices(id,legal_entity_id,document_number,purchase_order_id,supplier_invoice_number,invoice_date,due_date,amount,currency,notes,status,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11) RETURNING *`,
        [id, input.legalEntityId, documentNumber, input.purchaseOrderId, input.supplierInvoiceNumber,
         input.invoiceDate, input.dueDate ?? null, input.amount, input.currency.toUpperCase(),
         input.notes ?? null, actor.id]);
      const created = this.map(rows[0]);
      await this.audit(actor, input.legalEntityId, 'supplier_invoice.created', id,
        { ...created, receivedValue, tolerance: INVOICE_MATCH_TOLERANCE, authorityLevel: evaluation.level, remainingAfter: remaining - input.amount }, c);
      return { ...created, receivedValue };
    });
  }
  private async transition(id: string, entity: string, actor: Actor, from: string[], to: string, action: string, reason?: string) {
    return this.db.transaction(async (c) => {
      const before = await this.get(id, entity, c);
      if (!before) throw new NotFoundException('Supplier invoice not found for legal entity');
      if (!from.includes(before.status)) {
        throw new ConflictException(`Cannot move a ${before.status} supplier invoice to ${to}; allowed from: ${from.join(', ')}`);
      }
      if (to === 'approved') {
        await this.assertThreeWayMatch(c, before.purchaseOrderId, entity, before.amount, before.purchaseOrderId);
      }
      const { rows } = await c.query<Row>(
        `UPDATE supplier_invoices SET status=$3, void_reason=COALESCE($5,void_reason), version=version+1, updated_at=now()
         WHERE id=$1::uuid AND legal_entity_id=$2::uuid AND status=ANY($4::text[]) RETURNING *`,
        [id, entity, to, from, reason ?? null]);
      if (!rows[0]) throw new ConflictException('Supplier invoice changed concurrently; reload and retry');
      const updated = this.map(rows[0]);
      await this.audit(actor, entity, action, id, updated, c);
      return updated;
    });
  }
  approve(id: string, entity: string, actor: Actor) { return this.transition(id, entity, actor, ['draft'], 'approved', 'supplier_invoice.approved'); }
  void(id: string, entity: string, reason: string, actor: Actor) { return this.transition(id, entity, actor, ['draft', 'approved'], 'void', 'supplier_invoice.voided', reason); }
}
