import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { Actor } from '../common/actor';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

@Injectable() export class SupplierStatementService {
  constructor(private readonly db: DatabaseService) {}

  private async hasFinancePermission(actor: Actor, entity: string): Promise<boolean> {
    const { rows } = await this.db.query<Row>(`
      SELECT
        (SELECT COUNT(*) FROM user_profiles WHERE legal_entity_id=$1 AND status='active') AS profiles,
        EXISTS(
          SELECT 1 FROM role_assignments a
          JOIN roles r ON r.id=a.role_id AND r.status='active'
          JOIN role_permissions rp ON rp.role_id=r.id
            AND rp.permission_key IN ('finance.request','finance.approve')
          WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND a.status='active'
        ) AS finance_ok`, [entity, actor.id]);
    if (Number(rows[0].profiles) === 0) return true;
    return Boolean(rows[0].finance_ok);
  }

  async statement(partyId: string, entity: string, actor: Actor, from?: string, to?: string) {
    const { rows: parties } = await this.db.query<Row>(
      'SELECT id FROM parties WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [partyId, entity]);
    if (!parties[0]) throw new NotFoundException('Party not found for legal entity');
    if (!await this.hasFinancePermission(actor, entity)) {
      return { partyId, legalEntityId: entity, restricted: true, orders: [], invoices: [], payments: [], totals: [] };
    }
    const params = [partyId, entity, from ?? null, to ?? null];
    const { rows: orderRows } = await this.db.query<Row>(`
      SELECT id, document_number, total, currency, status, created_at FROM purchase_orders
      WHERE supplier_party_id=$1::uuid AND legal_entity_id=$2::uuid AND status='issued'
        AND ($3::date IS NULL OR created_at::date >= $3::date)
        AND ($4::date IS NULL OR created_at::date <= $4::date)
      ORDER BY created_at ASC LIMIT 1000`, params);
    const { rows: invoiceRows } = await this.db.query<Row>(`
      SELECT inv.id, inv.supplier_invoice_number, inv.amount, inv.currency, inv.status, inv.invoice_date
      FROM supplier_invoices inv JOIN purchase_orders po ON po.id=inv.purchase_order_id
      WHERE po.supplier_party_id=$1::uuid AND inv.legal_entity_id=$2::uuid AND inv.status='approved'
        AND ($3::date IS NULL OR inv.invoice_date >= $3::date)
        AND ($4::date IS NULL OR inv.invoice_date <= $4::date)
      ORDER BY inv.invoice_date ASC LIMIT 1000`, params);
    const { rows: paymentRows } = await this.db.query<Row>(`
      SELECT pay.id, pay.document_number, pay.amount, pay.currency, pay.status, pay.paid_on
      FROM payments pay JOIN purchase_orders po ON po.id=pay.purchase_order_id
      WHERE po.supplier_party_id=$1::uuid AND pay.legal_entity_id=$2::uuid AND pay.status='recorded'
        AND ($3::date IS NULL OR pay.paid_on >= $3::date)
        AND ($4::date IS NULL OR pay.paid_on <= $4::date)
      ORDER BY pay.paid_on ASC LIMIT 1000`, params);
    const { rows: receivedRows } = await this.db.query<Row>(`
      SELECT r.purchase_order_id, COALESCE(SUM(rl.quantity * pol.unit_price),0) AS received_value
      FROM purchase_order_receipts r
      JOIN purchase_order_receipt_lines rl ON rl.receipt_id=r.id
      JOIN purchase_order_lines pol ON pol.id=rl.purchase_order_line_id
      WHERE r.status='received' AND r.purchase_order_id = ANY($1::uuid[])
      GROUP BY r.purchase_order_id`, [orderRows.map(r => String(r.id))]);
    const receivedByOrder = new Map(receivedRows.map(r => [String(r.purchase_order_id), Number(r.received_value)]));
    const orders = orderRows.map(r => ({ id: String(r.id), documentNumber: r.document_number ? String(r.document_number) : null,
      amount: Number(r.total), currency: String(r.currency), status: String(r.status), date: iso(r.created_at).slice(0, 10),
      receivedValue: receivedByOrder.get(String(r.id)) ?? 0 }));
    const invoices = invoiceRows.map(r => ({ id: String(r.id), supplierInvoiceNumber: String(r.supplier_invoice_number),
      amount: Number(r.amount), currency: String(r.currency), status: String(r.status), date: iso(r.invoice_date).slice(0, 10) }));
    const payments = paymentRows.map(r => ({ id: String(r.id), documentNumber: r.document_number ? String(r.document_number) : null,
      amount: Number(r.amount), currency: String(r.currency), status: String(r.status), date: iso(r.paid_on).slice(0, 10) }));
    const codes = [...new Set([...orders, ...invoices, ...payments].map(x => x.currency))].sort();
    const sum = (rows: { currency: string; amount: number }[], code: string) =>
      rows.filter(r => r.currency === code).reduce((s, r) => s + r.amount, 0);
    const totals = codes.map(code => {
      const ordersTotal = sum(orders, code), invoicesTotal = sum(invoices, code), paymentsTotal = sum(payments, code);
      const receivedTotal = orders.filter(o => o.currency === code).reduce((s, o) => s + o.receivedValue, 0);
      return { currency: code, ordersTotal, invoicesTotal, paymentsTotal, receivedTotal, balance: invoicesTotal - paymentsTotal };
    });
    return { partyId, legalEntityId: entity, restricted: false, orders, invoices, payments, totals };
  }
}
