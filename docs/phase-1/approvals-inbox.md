# Approvals inbox and task board (24 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

- `GET /approvals/inbox?legalEntityId=…` (`finance.approve`): running
  requests whose current step is assigned to the actor, their role, or them
  as substitute, with the amount inside the step band, excluding requests
  they started (separation of requester and approver). Read-only; the
  existing decision endpoint re-checks every rule.
- `GET /tasks/mine?legalEntityId=…` (`tasks.read`): tasks assigned to the
  current actor, optional status filter.
- Decisions keep using `POST /workflow-instances/:id/decisions`, now behind
  the existing confirmation gate (428 without `x-confirm-action` /
  `x-confirm-target` / `x-idempotency-key`), with a written reason required
  for reject/return, and self-approval refused as a 409 separation conflict.
  No authority rule or financial limit was changed.
- Web: «الموافقات والمهام» section — pending approvals (requester, operation,
  amount/currency, age), approve/reject with mandatory rejection reason and
  a confirm step, list refresh after a decision; my tasks with status and
  advance; unread notification count, opening one marks it read; empty and
  error states in Arabic/English. No new dependency, no escalation timers.
