CREATE TABLE IF NOT EXISTS roles (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roles_code_unique UNIQUE (legal_entity_id, code)
);
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id),
  permission_key text NOT NULL CHECK (permission_key IN (
    'projects.read','projects.write','documents.read','documents.write',
    'tasks.read','tasks.write','master_data.read','master_data.write',
    'employees.read','employees.write','audit.read','roles.manage'
  )),
  PRIMARY KEY (role_id, permission_key)
);
CREATE TABLE IF NOT EXISTS role_assignments (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  role_id uuid NOT NULL REFERENCES roles(id),
  actor_id text NOT NULL,
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_unique_idx
  ON role_assignments(legal_entity_id, role_id, actor_id, COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid), COALESCE(site_id,'00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status='active';
CREATE INDEX IF NOT EXISTS role_assignments_actor_idx ON role_assignments(legal_entity_id,actor_id,status);
DROP TRIGGER IF EXISTS roles_set_updated_at ON roles;
CREATE TRIGGER roles_set_updated_at BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
