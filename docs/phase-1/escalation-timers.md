# Escalation timers (24 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

- `ApprovalWorkflowService.escalateOverdue()` sweeps running requests whose
  current step has `escalation_after_hours`; step age runs from the last
  `workflow_action` on the current sequence, or `updated_at` when there is
  none. Overdue requests notify `escalation_actor_id` (type, amount/currency,
  requester, entity, overdue hours) and record a `workflow.escalated` audit
  event with actor `system`.
- A step with no `escalation_actor_id` is logged and left untouched; nobody
  is guessed, and no escalation row is claimed, so configuring an actor
  later lets the next sweep escalate it.
- Deduplication: migration `0024_workflow_escalations` adds a table with
  `UNIQUE(instance_id, sequence)`. A table was chosen over a column on
  `workflow_instances` because it keeps history across steps, and the unique
  constraint makes concurrent sweeps safe: only the sweep that inserts the
  row sends the notification and writes the audit, in one transaction.
- Scheduling in `main.ts` follows the existing pattern: one run at startup
  plus `setInterval` with `unref()`, interval from
  `ESCALATION_SWEEP_INTERVAL_MS` (default 1 hour), failures logged as
  warnings without stopping the app.
- No authority rule, financial limit, or approval decision changed;
  notifications and tracking only. No new dependency, no new UI.

## Trigger: lazy sweep before list reads (no cron, free-tier friendly)

`escalateDueTasks(legalEntityId)` runs before approval-inbox and
workflow-instance list reads, entity-scoped with a batch limit of
100. A sweep failure is logged and never blocks the read. A future
real cron can call the same function.
