# Partial receipts

Receipt create accepts optional `lines: [{purchaseOrderLineId,
quantity}]`; without lines it receives the remaining quantity of
every line (old clients unchanged). Duplicate lines are summed
before validation; foreign lines and non-positive quantities are
refused; historical received plus new quantity may not exceed the
ordered quantity (409 with the numbers). A new receipt is refused
only when the order is already fully received. Three-way match
already values receipts from receipt lines, so partial receipts
cap invoices at the partial received value.

Migration 0036 drops the old unique index
`purchase_order_receipts_active_idx` (one active receipt per order),
which made a second partial receipt impossible, and replaces it
with a plain (purchase_order_id, status) index. Rolling back
requires resolving duplicate active receipts first.
