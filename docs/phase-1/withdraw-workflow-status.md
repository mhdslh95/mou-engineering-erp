# Withdraw workflow status

Withdrawing a submitted purchase request returned 500 because the
service sets the workflow instance to `cancelled`, which the
`workflow_instances_status_check` constraint did not allow
(running/approved/rejected/returned only). Migration 0035 widens the
constraint to include `cancelled`; its down migration maps cancelled
rows back to `returned` before restoring the old constraint. No
service or UI logic changed.
