-- P1-07.1 configurable approval routes (steps, assignee and substitute, amount bounds,
-- escalation) and P1-07.2 start/approve/reject/return with a recorded reason.
CREATE TABLE IF NOT EXISTS workflow_definitions (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  document_type text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, code)
);

CREATE TABLE IF NOT EXISTS workflow_steps (
  id uuid PRIMARY KEY,
  workflow_id uuid NOT NULL REFERENCES workflow_definitions(id),
  sequence integer NOT NULL CHECK (sequence > 0),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  assignee_type text NOT NULL CHECK (assignee_type IN ('role','actor')),
  assignee_id text NOT NULL,
  substitute_actor_id text,
  min_amount numeric(18,2) CHECK (min_amount IS NULL OR min_amount >= 0),
  max_amount numeric(18,2) CHECK (max_amount IS NULL OR max_amount >= 0),
  escalation_after_hours integer CHECK (escalation_after_hours IS NULL OR escalation_after_hours > 0),
  escalation_actor_id text,
  UNIQUE (workflow_id, sequence),
  CHECK (max_amount IS NULL OR min_amount IS NULL OR max_amount >= min_amount)
);

CREATE TABLE IF NOT EXISTS workflow_instances (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  workflow_id uuid NOT NULL REFERENCES workflow_definitions(id),
  document_type text NOT NULL,
  document_id uuid,
  amount numeric(18,2),
  currency text,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','approved','rejected','returned')),
  current_sequence integer NOT NULL DEFAULT 1 CHECK (current_sequence > 0),
  started_by text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workflow_instances_entity_idx ON workflow_instances(legal_entity_id, status, created_at);

CREATE TABLE IF NOT EXISTS workflow_actions (
  id uuid PRIMARY KEY,
  instance_id uuid NOT NULL REFERENCES workflow_instances(id),
  sequence integer NOT NULL,
  action text NOT NULL CHECK (action IN ('start','approve','reject','return')),
  actor_id text NOT NULL,
  acting_for text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workflow_actions_instance_idx ON workflow_actions(instance_id, created_at);
