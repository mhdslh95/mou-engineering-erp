CREATE TABLE users(
 id uuid PRIMARY KEY, legal_entity_id uuid NOT NULL REFERENCES legal_entities(id), actor_id text NOT NULL,
 email text NOT NULL, password_hash text NOT NULL, totp_secret text, totp_enabled boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 password_changed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(legal_entity_id,email), UNIQUE(legal_entity_id,actor_id));
CREATE TABLE auth_sessions(
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), device_id text NOT NULL, device_name text,
 access_token_hash text NOT NULL UNIQUE, refresh_token_hash text NOT NULL UNIQUE,
 access_expires_at timestamptz NOT NULL, refresh_expires_at timestamptz NOT NULL,
 revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX auth_sessions_user_idx ON auth_sessions(user_id,revoked_at);
CREATE TABLE auth_recovery_codes(
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), code_hash text NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE auth_outbox(
 id uuid PRIMARY KEY, user_id uuid REFERENCES users(id), kind text NOT NULL, recipient text NOT NULL, payload jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz);
CREATE TABLE auth_reset_tokens(
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
