# Withdraw DB test

`purchase-request-withdraw.db.spec.ts` runs the withdraw path against
real Postgres (skipped without `TEST_DATABASE_URL`, which CI
provides). It creates a submitted request with a running workflow
instance, withdraws it, and asserts the request and instance are
`cancelled` and the `purchase_request.withdrawn` audit row exists —
catching the `workflow_instances_status_check` constraint that caused
the production 500. A draft request must conflict. The test harness
now also applies 0025 (purchase_requests) and 0035 (cancelled status).
