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

Known blocker: the unique index
`purchase_order_receipts_active_idx` still allows only one active
receipt per order at the database level, so a second partial
receipt will fail until a separate migration slice revises that
index. This slice does not touch it (no migrations allowed).
