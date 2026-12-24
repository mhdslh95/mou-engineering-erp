# Print documents

Purchase orders and supplier invoices have a per-row Print button opening
a print sheet in the same SPA: legal-entity header, branch, document
number, date, supplier, status, summary table, total/currency, and
signature/approval lines. `@media print` hides everything except the
sheet (A4, RTL). The API returns no line items for orders/invoices, so
the sheet shows the document summary; a line-items endpoint would be
needed for itemised printing. No PDF library or API change.

Purchase orders have no creation-date field in the web state, so the
sheet shows "—" for the date until the API/state carries `createdAt`.
