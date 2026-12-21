DROP TABLE IF EXISTS auth_login_attempts;
ALTER TABLE users DROP COLUMN IF EXISTS locked_until;
ALTER TABLE users DROP COLUMN IF EXISTS failed_login_count;
ALTER TABLE users DROP COLUMN IF EXISTS totp_last_counter;
ALTER TABLE auth_sessions DROP COLUMN IF EXISTS scope;
