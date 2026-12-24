-- Escalation sweep bookkeeping: one escalation per workflow instance per
-- step. A dedicated table (not a column on workflow_instances) keeps the
-- history when a request moves to a later step and escalates again there,
-- and the unique constraint makes concurrent sweeps safe: only the sweep
-- that inserts the row sends the notification and writes the audit event.
CREATE TABLE IF NOT EXISTS workflow_escalations (
  id uuid PRIMARY KEY,
  instance_id uuid NOT NULL REFERENCES workflow_instances(id),
  sequence integer NOT NULL CHECK (sequence > 0),
  escalation_actor_id text NOT NULL,
  escalated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (instance_id, sequence)
);
