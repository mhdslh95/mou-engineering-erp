-- P1-05.2 project participants (party roles with clear periods) and P1-05.4 project lifecycle
-- phases that may run in parallel. No project templates in this migration; they are tracked as
-- backlog so the phase model settles first.
CREATE TABLE IF NOT EXISTS project_participants (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id),
  party_id uuid NOT NULL REFERENCES parties(id),
  role text NOT NULL CHECK (role IN ('client','consultant','contractor','subcontractor','supplier','funder','partner')),
  starts_on date,
  ends_on date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  notes text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS project_participants_active_idx
  ON project_participants(project_id, party_id, role) WHERE status='active';
CREATE INDEX IF NOT EXISTS project_participants_project_idx
  ON project_participants(project_id, status);

CREATE TABLE IF NOT EXISTS project_phases (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  sequence integer NOT NULL DEFAULT 1 CHECK (sequence > 0),
  parallel_group text,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','blocked','completed','cancelled')),
  planned_start date,
  planned_end date,
  actual_start date,
  actual_end date,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, code),
  CHECK (planned_end IS NULL OR planned_start IS NULL OR planned_end >= planned_start)
);
CREATE INDEX IF NOT EXISTS project_phases_project_idx ON project_phases(project_id, sequence);

DROP TRIGGER IF EXISTS project_participants_set_updated_at ON project_participants;
CREATE TRIGGER project_participants_set_updated_at BEFORE UPDATE ON project_participants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS project_phases_set_updated_at ON project_phases;
CREATE TRIGGER project_phases_set_updated_at BEFORE UPDATE ON project_phases FOR EACH ROW EXECUTE FUNCTION set_updated_at();
