# Three-way match

Supplier invoices now require a goods receipt: received value is
SUM(receipt line quantity x purchase order line unit_price) over
`received` receipts. No receipt, or an invoice amount above the
received value, is a 409 naming the purchase order and both amounts.
The check runs in the create transaction and again on approve.
`INVOICE_MATCH_TOLERANCE = 0` — no tolerance, because paying for
undelivered goods is the risk being closed; whether the owner wants
a tolerance (and how much) is an open owner decision, changeable in
one place. Audit `supplier_invoice.created` records `receivedValue`
and `tolerance`; the response map includes `receivedValue`.
