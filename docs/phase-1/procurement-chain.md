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

## Order cancel guard (#80)
Cancelling is refused while an active receipt, recorded payments,
or a non-void supplier invoice exists; the message names what to
unwind first (invoice → payments → receipt → order).
`apps/api/src/purchase-orders/purchase-orders.service.ts`,
test `purchase-order-cancel-guard.spec.ts`.

## Supplier statement received value (#81)
Each order carries `receivedValue`, totals carry `receivedTotal`;
balance stays invoices minus payments.
`apps/api/src/parties/supplier-statement.service.ts`,
test `supplier-statement-received.spec.ts`.

## Order line quantities (#82)
`GET /purchase-orders/:id` lines carry `receivedQuantity` and
`remainingQuantity`; the UI shows ordered/received/remaining and
defaults receipt quantity to remaining.
Test `order-line-received.spec.ts` + `App.spec.tsx`.

## Receipt form reset (#83)
Fields close after success and after cancelling a receipt, and
stay open with quantities on server refusal. `App.spec.tsx`.
