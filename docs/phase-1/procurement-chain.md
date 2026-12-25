# Procurement chain (as implemented)

## Purchase request
`POST /api/v1/purchase-requests` → draft; `POST /:id/submit` →
submitted (workflow instance); approval → approved. Cancel from
draft/returned, and from approved when no active order exists
(#65). Withdraw a submitted request with a required reason
(`POST /:id/withdraw`, #72; workflow instance cancelled, #73).
Service: `apps/api/src/purchase-requests/`. Tests:
`purchase-request-withdraw.db.spec.ts` (real Postgres, #74).

## Purchase order
Created from an approved request within the actor's authority
limit; `POST /:id/issue` → issued (required for receipts and
invoices); cancel supported. Lines carry quantity/unit price.
Service: `apps/api/src/purchase-orders/`.

## Goods receipt
Full or partial per line (`lines?: {purchaseOrderLineId,
quantity}[]`, #77). Over-receipt refused with ordered/received/
requested numbers; multiple receipts per order allowed until
complete (migration 0036 dropped the one-active-receipt index);
a receipt after completion is refused. Service:
`apps/api/src/purchase-order-receipts/`. Tests:
`partial-receipts.db.spec.ts`. UI quantities: #78.

## Supplier invoice (three-way match)
Requires an issued order and a receipt; amount ≤ received value
(Σ received quantity × unit price), rechecked on approve;
`INVOICE_MATCH_TOLERANCE = 0` (#76, owner decision open).
Service: `apps/api/src/supplier-invoices/`.

## Payments
Recorded against an issued order, amount ≤ remaining of the
order total after recorded payments, authority limit, audit,
void. Service: `apps/api/src/payments/`.

## Numbering
`PR-{YYYY}-NNNN` / `PO-{YYYY}-NNNN` / `GR-{YYYY}-NNNN`, yearly
reset; cancelled documents keep their number (current behaviour,
owner decision open).

## Escalation
`escalateOverdue` runs lazily before approval inbox/instance
reads (#75); no cron yet (interval decision open).
