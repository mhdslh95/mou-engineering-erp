# Purchase order receipts

Migration 0032 adds receipts and receipt lines. Only issued orders can
be received, one active receipt per order (partial unique index), and
lines/quantities copy from the order. Full receipt only in this slice:
no partial receipt, and no link to payments. Cancelling a receipt
frees the order for a new receipt. Audit events:
`purchase_order.received`, `purchase_order.receipt_cancelled`.
