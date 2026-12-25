# Withdraw submitted purchase request

`POST /purchase-requests/:id/withdraw` with a required reason cancels a
`submitted` request before approval and cancels its running workflow
instance so it leaves the approvals inbox. Cancel remains for draft,
returned, and approved-without-active-order requests. Audit:
`purchase_request.withdrawn` with reason. Same `purchase.request`
permission as cancel.
