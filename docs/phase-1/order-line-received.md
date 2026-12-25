# Order line received quantities

`GET /purchase-orders/:id` lines carry `receivedQuantity` (one
grouped query over received receipts) and `remainingQuantity`.
The receipt form shows ordered/received/remaining per line,
defaults the quantity to remaining, and disables fully received
lines.
