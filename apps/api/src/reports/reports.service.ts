import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

type Row = Record<string, unknown>;
@Injectable() export class ReportsService {
  constructor(private readonly db: DatabaseService) {}
  async purchases(entity: string, from?: string, to?: string) {
    const now = new Date();
    const start = from ?? `${now.toISOString().slice(0, 8)}01`;
    const end = to ?? now.toISOString().slice(0, 10);
    if (start > end) throw new BadRequestException('from must not be after to');
    const orders = await this.db.query<Row>(
      `SELECT id, document_number, supplier_party_id, status, total AS amount, currency, created_at::date AS date
       FROM purchase_orders WHERE legal_entity_id=$1::uuid AND status<>'cancelled'
         AND created_at::date BETWEEN $2::date AND $3::date ORDER BY created_at`, [entity, start, end]);
    const invoices = await this.db.query<Row>(
      `SELECT id, supplier_invoice_number AS document_number, status, amount, currency, invoice_date AS date
       FROM supplier_invoices WHERE legal_entity_id=$1::uuid AND invoice_date BETWEEN $2::date AND $3::date
       ORDER BY invoice_date`, [entity, start, end]);
    const payments = await this.db.query<Row>(
      `SELECT id, document_number, status, amount, currency, paid_on AS date
       FROM payments WHERE legal_entity_id=$1::uuid AND status<>'voided'
         AND paid_on BETWEEN $2::date AND $3::date ORDER BY paid_on`, [entity, start, end]);
    const summarize = (rows: Row[]) => {
      const byCurrency = new Map<string, number>();
      for (const r of rows) byCurrency.set(String(r.currency), (byCurrency.get(String(r.currency)) ?? 0) + Number(r.amount));
      return { count: rows.length, byCurrency: [...byCurrency].map(([currency, amount]) => ({ currency, amount })),
        rows: rows.map(r => ({ id: String(r.id), number: r.document_number ? String(r.document_number) : null,
          date: r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date),
          party: r.supplier_party_id ? String(r.supplier_party_id) : null, status: String(r.status),
          amount: Number(r.amount), currency: String(r.currency) })) };
    };
    const invoiceSummary = summarize(invoices.rows);
    const paymentSummary = summarize(payments.rows);
    const remainingMap = new Map<string, number>();
    for (const c of invoiceSummary.byCurrency) remainingMap.set(c.currency, c.amount);
    for (const c of paymentSummary.byCurrency) remainingMap.set(c.currency, (remainingMap.get(c.currency) ?? 0) - c.amount);
    return { from: start, to: end, orders: summarize(orders.rows), invoices: invoiceSummary, payments: paymentSummary,
      remaining: { byCurrency: [...remainingMap].map(([currency, amount]) => ({ currency, amount })) } };
  }
}
