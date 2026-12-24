# Cancel approved purchase request

An approved request with no active (`draft`/`issued`) purchase order
can now be cancelled under `purchase.request`. With an active order
the API returns 409 telling the user to cancel the order first. The
audit event is `purchase_request.cancelled_after_approval` with actor,
time and optional reason. The web shows Cancel on approved requests
without an active order, with confirmation.
