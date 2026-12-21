DROP TRIGGER IF EXISTS authority_approvals_set_updated_at ON authority_approvals;
DROP TRIGGER IF EXISTS authority_limits_set_updated_at ON authority_limits;
DROP TABLE IF EXISTS authority_approvals;
DROP TABLE IF EXISTS authority_delegation_permissions;
DROP TABLE IF EXISTS authority_delegations;
DROP TABLE IF EXISTS authority_limits;
ALTER TABLE role_permissions DROP CONSTRAINT IF EXISTS role_permissions_permission_key_check;
ALTER TABLE role_permissions ADD CONSTRAINT role_permissions_permission_key_check CHECK (permission_key IN (
  'projects.read','projects.write','documents.read','documents.write',
  'tasks.read','tasks.write','master_data.read','master_data.write',
  'employees.read','employees.write','audit.read','roles.manage'
));
DROP INDEX IF EXISTS role_assignments_scope_idx;
DROP INDEX IF EXISTS role_assignments_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_unique_idx
  ON role_assignments(legal_entity_id, role_id, actor_id, COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid), COALESCE(site_id,'00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status='active';
ALTER TABLE role_assignments DROP COLUMN IF EXISTS department_id;
ALTER TABLE role_assignments DROP COLUMN IF EXISTS branch_id;
