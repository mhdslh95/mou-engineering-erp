# Supplier invoices on purchase orders

`supplier-invoices` module (additive migration `0028_supplier_invoices`):
record an invoice against an **issued** purchase order only, amount within
the uninvoiced remaining (order total minus non-void invoices, 409 naming
the remaining), supplier invoice number unique per legal entity (409),
list/get with order/status filters, approve draft→approved and void
draft/approved→void with a mandatory reason (409 otherwise). Internal
number from numbering type `supplier_invoice`, null without a rule.
Authority limit via the existing engine; `finance.request` to record/read,
`finance.approve` to approve/void; audit on every action.

Decision for Mo: whether an approved invoice should be required before a
payment can be recorded against the order (currently payments and invoices
are independent records).
