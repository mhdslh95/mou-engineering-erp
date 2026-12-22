-- P1-08B.4: a server-side record that a sensitive operation was explicitly confirmed,
-- keyed by the caller and an idempotency key so a replay cannot execute it twice.
CREATE TABLE IF NOT EXISTS operation_confirmations (
  id uuid PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  idempotency_key text NOT NULL,
  legal_entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (actor_id, action, target, idempotency_key)
);
CREATE INDEX IF NOT EXISTS operation_confirmations_action_idx ON operation_confirmations(action, created_at);
