-- P1-06.3 document permissions, sharing and temporary links, and P1-06.4 upload policy
-- (allowed types, size ceiling) with a retention window applied to new versions.
CREATE TABLE IF NOT EXISTS document_shares (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_id uuid NOT NULL REFERENCES documents(id),
  grantee_type text NOT NULL CHECK (grantee_type IN ('actor','party')),
  grantee_id text NOT NULL,
  permission text NOT NULL CHECK (permission IN ('view','download','edit')),
  expires_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','revoked')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by text,
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS document_shares_active_idx
  ON document_shares(document_id, grantee_type, grantee_id, permission) WHERE status='active';
CREATE INDEX IF NOT EXISTS document_shares_document_idx ON document_shares(document_id, status);

CREATE TABLE IF NOT EXISTS document_access_links (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_id uuid NOT NULL REFERENCES documents(id),
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  uses integer NOT NULL DEFAULT 0 CHECK (uses >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by text,
  revoked_at timestamptz,
  UNIQUE (token_hash)
);
CREATE INDEX IF NOT EXISTS document_access_links_document_idx ON document_access_links(document_id, status);

CREATE TABLE IF NOT EXISTS document_policies (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  max_size_bytes bigint NOT NULL CHECK (max_size_bytes > 0),
  allowed_mime_types text NOT NULL,
  retention_days integer CHECK (retention_days IS NULL OR retention_days > 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id)
);

ALTER TABLE documents ADD COLUMN IF NOT EXISTS retention_until date;

DROP TRIGGER IF EXISTS document_policies_set_updated_at ON document_policies;
CREATE TRIGGER document_policies_set_updated_at BEFORE UPDATE ON document_policies FOR EACH ROW EXECUTE FUNCTION set_updated_at();
