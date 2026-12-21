CREATE UNIQUE INDEX IF NOT EXISTS legal_entities_code_unique_idx ON legal_entities(code);
CREATE TABLE IF NOT EXISTS parties (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  code text NOT NULL,
  party_type text NOT NULL CHECK (party_type IN ('company','person')),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  tax_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, code)
);
CREATE TABLE IF NOT EXISTS party_roles (
  party_id uuid NOT NULL REFERENCES parties(id),
  role text NOT NULL CHECK (role IN ('client','consultant','contractor','subcontractor','supplier','partner','government','other')),
  PRIMARY KEY (party_id, role)
);
CREATE TABLE IF NOT EXISTS party_contacts (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  party_id uuid NOT NULL REFERENCES parties(id),
  name text NOT NULL,
  job_title text,
  email text,
  phone text,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS parties_legal_entity_status_idx ON parties(legal_entity_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS party_contacts_party_idx ON party_contacts(party_id,status);
DROP TRIGGER IF EXISTS parties_set_updated_at ON parties;
CREATE TRIGGER parties_set_updated_at BEFORE UPDATE ON parties FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS party_contacts_set_updated_at ON party_contacts;
CREATE TRIGGER party_contacts_set_updated_at BEFORE UPDATE ON party_contacts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
