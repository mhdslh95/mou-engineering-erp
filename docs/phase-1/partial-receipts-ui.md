# Partial receipts UI

Receive on an issued order now opens per-line quantity fields
(description, ordered quantity, default = ordered) and Confirm
receipt sends `lines` with the entered quantities; all-zero is
refused in the UI and API 409 messages are shown as-is. Supplier
invoices show received value next to the amount when the API
returns it.
