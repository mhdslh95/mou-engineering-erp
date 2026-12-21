CREATE TABLE IF NOT EXISTS cost_centers (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  project_id uuid REFERENCES projects(id),
  department_id uuid REFERENCES departments(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cost_centers_code_unique UNIQUE (legal_entity_id, code)
);
CREATE INDEX IF NOT EXISTS cost_centers_scope_idx ON cost_centers(legal_entity_id,project_id,department_id,status);
DROP TRIGGER IF EXISTS cost_centers_set_updated_at ON cost_centers;
CREATE TRIGGER cost_centers_set_updated_at BEFORE UPDATE ON cost_centers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
