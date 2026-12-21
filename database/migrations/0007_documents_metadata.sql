CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  party_id uuid REFERENCES parties(id),
  document_type text NOT NULL,
  title_ar text NOT NULL,
  title_en text NOT NULL,
  reference_code text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, reference_code)
);
CREATE TABLE IF NOT EXISTS document_versions (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_id uuid NOT NULL REFERENCES documents(id),
  version_number integer NOT NULL CHECK (version_number > 0),
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  storage_key text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_versions_version_number_unique UNIQUE (document_id, version_number),
  CONSTRAINT document_versions_sha256_unique UNIQUE (document_id, sha256)
);
CREATE INDEX IF NOT EXISTS documents_scope_idx ON documents(legal_entity_id,status,document_type,created_at DESC);
CREATE INDEX IF NOT EXISTS documents_project_idx ON documents(project_id,status);
CREATE INDEX IF NOT EXISTS document_versions_document_idx ON document_versions(document_id,version_number DESC);
DROP TRIGGER IF EXISTS documents_set_updated_at ON documents;
CREATE TRIGGER documents_set_updated_at BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();
