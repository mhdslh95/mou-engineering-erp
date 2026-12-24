import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { Actor } from '../common/actor';

type Row = Record<string, unknown>;
interface Totals { count: number; amount: number; }
const zero = (): Totals => ({ count: 0, amount: 0 });

@Injectable() export class ProjectFinancialsService {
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
    if (Number(rows[0].profiles) === 0) return true; // bootstrap scope, same as the guard
    return Boolean(rows[0].finance_ok);
  }

  async financials(projectId: string, entity: string, actor: Actor, currency?: string) {
    const { rows: projects } = await this.db.query<Row>(
      'SELECT id FROM projects WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [projectId, entity]);
    if (!projects[0]) throw new NotFoundException('Project not found for legal entity');
    if (!await this.hasFinancePermission(actor, entity)) {
      return { projectId, legalEntityId: entity, restricted: true, currencies: [] as unknown[] };
    }
    const cur = currency ? currency.toUpperCase() : null;
    const aggregate = async (sql: string) => {
      const { rows } = await this.db.query<Row>(sql, [projectId, entity, cur]);
      const byCurrency = new Map<string, Totals>();
      for (const r of rows) byCurrency.set(String(r.currency), { count: Number(r.count), amount: Number(r.amount) });
      return byCurrency;
    };
    const requests = await aggregate(`
      SELECT currency, COUNT(*) AS count, COALESCE(SUM(amount),0) AS amount
      FROM purchase_requests
      WHERE project_id=$1::uuid AND legal_entity_id=$2::uuid AND status='approved'
        AND ($3::text IS NULL OR currency=$3)
      GROUP BY currency`);
    const orders = await aggregate(`
      SELECT po.currency, COUNT(*) AS count, COALESCE(SUM(po.total),0) AS amount
      FROM purchase_orders po
      JOIN purchase_requests pr ON pr.id=po.purchase_request_id
      WHERE pr.project_id=$1::uuid AND po.legal_entity_id=$2::uuid AND po.status='issued'
        AND ($3::text IS NULL OR po.currency=$3)
      GROUP BY po.currency`);
    const payments = await aggregate(`
      SELECT pay.currency, COUNT(*) AS count, COALESCE(SUM(pay.amount),0) AS amount
      FROM payments pay
      JOIN purchase_orders po ON po.id=pay.purchase_order_id
      JOIN purchase_requests pr ON pr.id=po.purchase_request_id
      WHERE pr.project_id=$1::uuid AND pay.legal_entity_id=$2::uuid AND pay.status='recorded'
        AND ($3::text IS NULL OR pay.currency=$3)
      GROUP BY pay.currency`);
    const codes = [...new Set([...requests.keys(), ...orders.keys(), ...payments.keys()])].sort();
    return {
      projectId, legalEntityId: entity, restricted: false,
      currencies: codes.map(code => {
        const approvedRequests = requests.get(code) ?? zero();
        const issuedOrders = orders.get(code) ?? zero();
        const recordedPayments = payments.get(code) ?? zero();
        return { currency: code, approvedRequests, issuedOrders, recordedPayments,
          remainingOnIssuedOrders: issuedOrders.amount - recordedPayments.amount };
      }),
    };
  }
}
