CREATE TABLE IF NOT EXISTS legal_entities (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  country_code char(2) NOT NULL,
  base_currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, code)
);
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY,
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  branch_id uuid REFERENCES branches(id),
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','on_hold','completed','archived')),
  currency char(3) NOT NULL,
  start_date date,
  planned_end_date date,
  manager_name text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, code),
  CHECK (planned_end_date IS NULL OR start_date IS NULL OR planned_end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS projects_status_idx ON projects(status);
CREATE INDEX IF NOT EXISTS projects_legal_entity_idx ON projects(legal_entity_id);
CREATE TABLE IF NOT EXISTS sites (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','on_hold','completed','archived')),
  address text,
  latitude numeric(10,7) CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude numeric(10,7) CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS sites_project_idx ON sites(project_id);
CREATE TABLE IF NOT EXISTS offline_operations (
  operation_id uuid PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  operation_type text NOT NULL,
  actor_id text NOT NULL,
  payload jsonb NOT NULL,
  base_version integer,
  status text NOT NULL CHECK (status IN ('pending','synced','conflict','failed','duplicate')),
  entity_id uuid,
  conflict_id uuid,
  result jsonb,
  message text NOT NULL DEFAULT '',
  client_created_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sync_conflicts (
  id uuid PRIMARY KEY,
  operation_id uuid NOT NULL REFERENCES offline_operations(operation_id),
  entity_type text NOT NULL CHECK (entity_type IN ('project','site')),
  entity_id uuid NOT NULL,
  base_version integer NOT NULL,
  server_version integer NOT NULL,
  client_payload jsonb NOT NULL,
  server_snapshot jsonb NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved_keep_server','resolved_apply_client')),
  resolved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS sync_conflicts_status_idx ON sync_conflicts(status);
CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY,
  actor_id text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  before_snapshot jsonb,
  after_snapshot jsonb,
  correlation_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_entity_idx ON audit_events(entity_type, entity_id, created_at);
