ALTER TABLE auth_sessions ADD COLUMN scope text NOT NULL DEFAULT 'full' CHECK(scope IN ('full','totp_enrolment'));
ALTER TABLE users ADD COLUMN totp_last_counter bigint;
ALTER TABLE users ADD COLUMN failed_login_count integer NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until timestamptz;
CREATE TABLE auth_login_attempts(
 ip text PRIMARY KEY, attempts integer NOT NULL DEFAULT 0, locked_until timestamptz, last_attempt_at timestamptz NOT NULL DEFAULT now());
