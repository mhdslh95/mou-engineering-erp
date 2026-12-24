# Purchase requests (24 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

- New `purchase_requests` table (migration `0025`): entity, document number,
  requester, optional cost center/project/site/supplier party, description,
  amount/currency, optional required date, status
  (draft/submitted/approved/rejected/returned/cancelled), workflow instance
  reference, version and timestamps. No payments, invoices, journal
  entries, or balances.
- API under `purchase.request` (new permission key): create draft, list,
  details, submit, cancel — entity-isolated and audited like other modules.
- Submit runs the existing authority engine (`purchase.request` operation;
  note the engine also requires `finance.request`), allocates the document
  number atomically from the entity's active `purchase_request` numbering
  rule when one exists (project-scoped rule preferred), and starts a
  `purchase_request` workflow instance. Without an active workflow
  definition for the entity, submit fails with a clear error.
- Decision outcomes write back to the request status from the workflow
  decision path; approval rules stay only in the engine.
- Web «طلبات الشراء» section: list with status/amount/requester, create
  form with optional cost center/project/supplier, submit and cancel for
  drafts, empty/error states in Arabic/English, no new dependency.

Decisions for Mo: grant `purchase.request` (and `finance.request`) to the
right roles; create the `purchase_request` workflow definition and numbering
rule per entity; confirm whether a missing numbering rule should block
submission instead of leaving the number empty.
