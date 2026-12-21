// Shared scope SQL for P1-03.3. Both the global PermissionGuard and the authority
// engine resolve permissions through these fragments so a rule can never exist in
// one place and be missing in the other.
//
// Parameter contract (identical everywhere they are embedded):
//   $1 legal_entity_id  $2 actor_id  $3 permission_key
//   $4 branch_id        $5 department_id  $6 project_id  $7 site_id
// A NULL scope parameter means "the caller did not narrow this request", so only
// entity-wide grants match. A scoped grant never covers an unscoped request.
export const ROLE_PERMISSION_EXISTS = `EXISTS(
  SELECT 1 FROM role_assignments a
  JOIN roles r ON r.id=a.role_id AND r.status='active'
  JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_key=$3
  WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND a.status='active'
    AND (a.branch_id IS NULL OR a.branch_id=$4)
    AND (a.department_id IS NULL OR a.department_id=$5)
    AND (a.project_id IS NULL OR a.project_id=$6)
    AND (a.site_id IS NULL OR a.site_id=$7))`;

// A delegation is only effective while it is active, inside its window, inside its
// scope, and while the delegator still holds the delegated permission themselves.
// Re-checking the delegator at use time means revoking the delegator's role also
// revokes everything they handed out.
export const DELEGATED_PERMISSION_EXISTS = `EXISTS(
  SELECT 1 FROM authority_delegations d
  JOIN authority_delegation_permissions dp ON dp.delegation_id=d.id AND dp.permission_key=$3
  JOIN role_assignments da ON da.legal_entity_id=d.legal_entity_id AND da.actor_id=d.delegator_actor_id AND da.status='active'
  JOIN roles dr ON dr.id=da.role_id AND dr.status='active'
  JOIN role_permissions drp ON drp.role_id=dr.id AND drp.permission_key=$3
  WHERE d.legal_entity_id=$1 AND d.delegate_actor_id=$2 AND d.status='active'
    AND now()>=d.starts_at AND now()<d.ends_at
    AND (d.branch_id IS NULL OR d.branch_id=$4)
    AND (d.department_id IS NULL OR d.department_id=$5)
    AND (d.project_id IS NULL OR d.project_id=$6)
    AND (d.site_id IS NULL OR d.site_id=$7)
    AND (da.branch_id IS NULL OR d.branch_id IS NULL OR da.branch_id=d.branch_id)
    AND (da.department_id IS NULL OR d.department_id IS NULL OR da.department_id=d.department_id)
    AND (da.project_id IS NULL OR d.project_id IS NULL OR da.project_id=d.project_id)
    AND (da.site_id IS NULL OR d.site_id IS NULL OR da.site_id=d.site_id))`;

export const PERMISSION_EXISTS = `((${ROLE_PERMISSION_EXISTS}) OR (${DELEGATED_PERMISSION_EXISTS}))`;
