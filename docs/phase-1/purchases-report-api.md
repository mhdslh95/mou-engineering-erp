# Purchases report API

`GET /api/v1/reports/purchases?legalEntityId=&from=&to=` under
`purchase.request`. Dates are `YYYY-MM-DD`, inclusive; defaults are the
current month start to today; `from > to` returns 400. Orders exclude
cancelled and filter by `created_at::date`; invoices by
`invoice_date`; payments exclude voided and filter by `paid_on`.
Totals are grouped per currency server-side (no 500-row browser cap),
remaining is invoices minus payments per currency, and compact rows
are included for printing. The web report card and its CSV/print use
this endpoint; the print sheet labels the range "الفترة / Period".
