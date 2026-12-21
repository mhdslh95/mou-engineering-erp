-- Idempotency is scoped to a legal entity, not global across entities.
ALTER TABLE offline_operations
  DROP CONSTRAINT IF EXISTS offline_operations_idempotency_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS offline_operations_entity_idempotency_unique_idx
  ON offline_operations(legal_entity_id, idempotency_key);

-- Defensive re-check for databases where 0002 was not yet applied or its
-- unique index was dropped manually.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM sync_conflicts GROUP BY operation_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'sync_conflicts contains duplicate operation_id rows; inspect and clean duplicates before applying unique index';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS sync_conflicts_operation_id_unique_idx
  ON sync_conflicts(operation_id);

ALTER TABLE legal_entities ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('active','archived'));
ALTER TABLE legal_entities ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('active','archived'));
ALTER TABLE branches ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version > 0);

CREATE TABLE IF NOT EXISTS departments (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  branch_id uuid REFERENCES branches(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, code)
);
CREATE INDEX IF NOT EXISTS departments_legal_entity_status_idx
  ON departments(legal_entity_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS departments_branch_idx ON departments(branch_id);

DROP TRIGGER IF EXISTS departments_set_updated_at ON departments;
CREATE TRIGGER departments_set_updated_at BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
