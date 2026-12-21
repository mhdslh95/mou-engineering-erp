CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  branch_id uuid REFERENCES branches(id),
  department_id uuid REFERENCES departments(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  job_title text,
  email text,
  phone text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employees_code_unique UNIQUE (legal_entity_id, code)
);
CREATE INDEX IF NOT EXISTS employees_scope_idx ON employees(legal_entity_id,status,department_id);
DROP TRIGGER IF EXISTS employees_set_updated_at ON employees;
CREATE TRIGGER employees_set_updated_at BEFORE UPDATE ON employees FOR EACH ROW EXECUTE FUNCTION set_updated_at();
