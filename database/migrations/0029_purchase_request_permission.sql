-- Add purchase.request to the role_permissions CHECK constraint; the key was
-- added to PERMISSION_KEYS in code without a migration, so granting it
-- failed with a check violation.
ALTER TABLE role_permissions DROP CONSTRAINT IF EXISTS role_permissions_permission_key_check;
ALTER TABLE role_permissions ADD CONSTRAINT role_permissions_permission_key_check CHECK (permission_key IN (
  'projects.read','projects.write','documents.read','documents.write',
  'tasks.read','tasks.write','master_data.read','master_data.write',
  'employees.read','employees.write','audit.read','roles.manage',
  'finance.request','finance.approve','purchase.request'
));
