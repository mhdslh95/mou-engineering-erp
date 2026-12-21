-- P1-03.3 authority scopes (entity/branch/department/project/site/operation)
-- P1-03.4 financial limits, time-boxed delegation, and creator/approver separation.

ALTER TABLE role_assignments ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id);
ALTER TABLE role_assignments ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES departments(id);
DROP INDEX IF EXISTS role_assignments_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_unique_idx
  ON role_assignments(legal_entity_id, role_id, actor_id,
    COALESCE(branch_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(department_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(site_id,'00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status='active';
CREATE INDEX IF NOT EXISTS role_assignments_scope_idx
  ON role_assignments(legal_entity_id,actor_id,branch_id,department_id,project_id,site_id);

ALTER TABLE role_permissions DROP CONSTRAINT IF EXISTS role_permissions_permission_key_check;
ALTER TABLE role_permissions ADD CONSTRAINT role_permissions_permission_key_check CHECK (permission_key IN (
  'projects.read','projects.write','documents.read','documents.write',
  'tasks.read','tasks.write','master_data.read','master_data.write',
  'employees.read','employees.write','audit.read','roles.manage',
  'finance.request','finance.approve'
));

CREATE TABLE IF NOT EXISTS authority_limits (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  role_id uuid REFERENCES roles(id),
  actor_id text,
  operation text NOT NULL CHECK (operation IN ('document.approve','purchase.request','payment.release','contract.award','expense.approve')),
  currency text NOT NULL CHECK (currency = upper(currency) AND char_length(currency) = 3),
  max_amount numeric(18,2) NOT NULL CHECK (max_amount > 0),
  period text NOT NULL DEFAULT 'per_transaction' CHECK (period IN ('per_transaction','per_day','per_month')),
  branch_id uuid REFERENCES branches(id),
  department_id uuid REFERENCES departments(id),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT authority_limits_one_holder CHECK ((role_id IS NULL) <> (actor_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS authority_limits_unique_idx
  ON authority_limits(legal_entity_id, COALESCE(role_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(actor_id,''), operation, currency,
    COALESCE(branch_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(department_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(site_id,'00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status='active';
CREATE INDEX IF NOT EXISTS authority_limits_lookup_idx
  ON authority_limits(legal_entity_id,operation,currency,status);

CREATE TABLE IF NOT EXISTS authority_delegations (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  delegator_actor_id text NOT NULL,
  delegate_actor_id text NOT NULL,
  reason text NOT NULL CHECK (char_length(btrim(reason)) >= 10),
  branch_id uuid REFERENCES branches(id),
  department_id uuid REFERENCES departments(id),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  revoked_at timestamptz,
  revoked_by text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT authority_delegations_distinct_actors CHECK (delegator_actor_id <> delegate_actor_id),
  CONSTRAINT authority_delegations_window CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS authority_delegations_delegate_idx
  ON authority_delegations(legal_entity_id,delegate_actor_id,status,ends_at);

CREATE TABLE IF NOT EXISTS authority_delegation_permissions (
  delegation_id uuid NOT NULL REFERENCES authority_delegations(id),
  permission_key text NOT NULL CHECK (permission_key IN (
    'projects.read','projects.write','documents.read','documents.write',
    'tasks.read','tasks.write','master_data.read','master_data.write',
    'employees.read','employees.write','audit.read','roles.manage',
    'finance.request','finance.approve'
  )),
  PRIMARY KEY (delegation_id, permission_key)
);

CREATE TABLE IF NOT EXISTS authority_approvals (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  operation text NOT NULL CHECK (operation IN ('document.approve','purchase.request','payment.release','contract.award','expense.approve')),
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency = upper(currency) AND char_length(currency) = 3),
  branch_id uuid REFERENCES branches(id),
  department_id uuid REFERENCES departments(id),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  requested_by text NOT NULL,
  requested_role text NOT NULL,
  required_level text NOT NULL CHECK (required_level IN ('level_1','level_2','level_3')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','returned','escalated')),
  decided_by text,
  decided_at timestamptz,
  decision_reason text,
  authority_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT authority_approvals_separation CHECK (decided_by IS NULL OR decided_by <> requested_by)
);
CREATE INDEX IF NOT EXISTS authority_approvals_usage_idx
  ON authority_approvals(legal_entity_id,requested_by,operation,currency,status,created_at);
CREATE INDEX IF NOT EXISTS authority_approvals_queue_idx
  ON authority_approvals(legal_entity_id,status,created_at);

DROP TRIGGER IF EXISTS authority_limits_set_updated_at ON authority_limits;
CREATE TRIGGER authority_limits_set_updated_at BEFORE UPDATE ON authority_limits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS authority_approvals_set_updated_at ON authority_approvals;
CREATE TRIGGER authority_approvals_set_updated_at BEFORE UPDATE ON authority_approvals FOR EACH ROW EXECUTE FUNCTION set_updated_at();
