UPDATE workflow_instances SET status='returned' WHERE status='cancelled';
ALTER TABLE workflow_instances DROP CONSTRAINT IF EXISTS workflow_instances_status_check;
ALTER TABLE workflow_instances ADD CONSTRAINT workflow_instances_status_check
  CHECK (status = ANY (ARRAY['running','approved','rejected','returned']));
