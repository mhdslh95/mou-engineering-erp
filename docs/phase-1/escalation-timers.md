# Escalation timers (lazy sweep)

The escalation sweep (`escalateOverdue`, from the earlier timers
slice) had no caller. It now runs lazily before approval-inbox and
workflow-instance list reads via `escalateDueTasks(legalEntityId)`:
no cron and no paid resource, which fits free hosting. Columns used:
`workflow_steps.escalation_after_hours` / `escalation_actor_id`,
`workflow_instances.status='running'` + `current_sequence`, step age
from the last `workflow_actions` row or instance `updated_at`.
Deduplication is the unique `workflow_escalations(instance_id,
sequence)` claim; the escalation actor gets a notification and a
`workflow.escalated` audit row, once per step. Instances without an
escalation actor are logged and left untouched. A sweep failure is
logged and never blocks the list read. Batch limit 100. A future real
cron can call the same function. No migration was needed; note
`workflow_tasks` has no `escalate_at` column — escalation lives on
workflow steps, not tasks.
