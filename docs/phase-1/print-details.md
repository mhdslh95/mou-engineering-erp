# Print details

Printing a purchase order now fetches `GET /purchase-orders/:id` first
and builds the sheet from the detail response, so the lines table and
the real `createdAt` date appear. If the fetch fails, the error is
shown and no empty sheet opens. Supplier invoices have no line-detail
endpoint yet, so their sheet keeps showing the available fields; a
detail endpoint is needed before invoice lines can print.
