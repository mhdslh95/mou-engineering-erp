DROP TABLE IF EXISTS spend_approvals;
DROP TABLE IF EXISTS financial_limits;
DROP TABLE IF EXISTS permission_delegations;
DROP INDEX IF EXISTS spend_approvals_entity_idx;
DROP INDEX IF EXISTS financial_limits_scope_idx;
DROP INDEX IF EXISTS permission_delegations_target_idx;
DROP INDEX IF EXISTS role_assignments_scope_idx;
DROP INDEX IF EXISTS role_assignments_scope_unique_idx;
ALTER TABLE role_assignments DROP COLUMN IF EXISTS cost_center_id;
ALTER TABLE role_assignments DROP COLUMN IF EXISTS department_id;
ALTER TABLE role_assignments DROP COLUMN IF EXISTS branch_id;
CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_unique_idx
  ON role_assignments(legal_entity_id, role_id, actor_id,
    COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status = 'active';
