# Supplier statement

Read-only `GET /parties/:id/statement` with `legalEntityId` and optional
`from`/`to` dates: issued purchase orders, approved supplier invoices,
recorded payments for the supplier (cancelled/void excluded), and totals
per currency — orders, approved invoices, payments, and balance
(invoices minus payments). Currencies are never summed together.
Financial data only for `finance.request`/`finance.approve`; otherwise
`restricted: true` with empty lists. Missing/cross-entity party is 404;
no activity returns empty lists and no totals. Web card in the parties
section with supplier picker, date filter, unified movement list, and
restricted/empty states.

Decision for Mo: whether draft invoices should appear on the statement
(currently approved only, matching the balance definition).
