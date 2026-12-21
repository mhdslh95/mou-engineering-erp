-- Serialises cumulative authority usage per holder, operation, and currency so two
-- concurrent requests cannot both pass a period ceiling they would jointly exceed.
CREATE TABLE IF NOT EXISTS authority_usage_locks (
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  holder_actor_id text NOT NULL,
  operation text NOT NULL,
  currency text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (legal_entity_id, holder_actor_id, operation, currency)
);
