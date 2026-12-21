-- P1-03.3: full scope keys on role assignments (entity/branch/department/project/site/cost center)
-- and time-boxed permission delegation. P1-03.4: financial limits, delegated approval and
-- requester/approver separation for spend decisions.
ALTER TABLE role_assignments ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES branches(id);
ALTER TABLE role_assignments ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES departments(id);
ALTER TABLE role_assignments ADD COLUMN IF NOT EXISTS cost_center_id uuid REFERENCES cost_centers(id);

DROP INDEX IF EXISTS role_assignments_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_scope_unique_idx
  ON role_assignments(legal_entity_id, role_id, actor_id,
    COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(site_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(cost_center_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS role_assignments_scope_idx
  ON role_assignments(legal_entity_id, actor_id, status, branch_id, department_id, cost_center_id);

CREATE TABLE IF NOT EXISTS permission_delegations (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  from_actor_id text NOT NULL,
  to_actor_id text NOT NULL,
  permission_key text NOT NULL CHECK (permission_key IN (
    'projects.read','projects.write','documents.read','documents.write',
    'tasks.read','tasks.write','master_data.read','master_data.write',
    'employees.read','employees.write','audit.read','roles.manage'
  )),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  branch_id uuid REFERENCES branches(id),
  department_id uuid REFERENCES departments(id),
  cost_center_id uuid REFERENCES cost_centers(id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  reason text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by text,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS permission_delegations_target_idx
  ON permission_delegations(legal_entity_id, to_actor_id, status);

CREATE TABLE IF NOT EXISTS financial_limits (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  role_id uuid REFERENCES roles(id),
  actor_id text,
  currency text NOT NULL,
  max_amount numeric(18,2) NOT NULL CHECK (max_amount >= 0),
  requires_second_approval boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS financial_limits_scope_idx
  ON financial_limits(legal_entity_id, status, currency);

CREATE TABLE IF NOT EXISTS spend_approvals (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_type text NOT NULL,
  document_id uuid,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  requested_by text NOT NULL,
  approved_by text,
  second_approver_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS spend_approvals_entity_idx
  ON spend_approvals(legal_entity_id, status, created_at);

DROP TRIGGER IF EXISTS financial_limits_set_updated_at ON financial_limits;
CREATE TRIGGER financial_limits_set_updated_at BEFORE UPDATE ON financial_limits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
