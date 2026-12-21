-- Remove duplicate index created by an earlier 0004 draft on databases that
-- already applied it; legal_entities.code already has UNIQUE from 0001.
DROP INDEX IF EXISTS legal_entities_code_unique_idx;
-- Exactly one active primary contact per party, enforced by PostgreSQL.
CREATE UNIQUE INDEX IF NOT EXISTS party_contacts_one_primary_idx
  ON party_contacts(party_id) WHERE is_primary AND status='active';
-- tax_id is intentionally NOT unique: the same real-world party may appear
-- under multiple legal entities/roles, tax identifiers differ by country,
-- and legacy/imported values may repeat. It is indexed for lookup/dedupe
-- review, but duplicate tax_id alone must not block creating a party.
CREATE INDEX IF NOT EXISTS parties_tax_id_idx ON parties(legal_entity_id, tax_id) WHERE tax_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS countries (
  code char(2) PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS currencies (
  code char(3) PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  symbol text,
  decimal_places integer NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 6),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS units_of_measure (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  symbol text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS exchange_rates (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  from_currency char(3) NOT NULL REFERENCES currencies(code),
  to_currency char(3) NOT NULL REFERENCES currencies(code),
  rate numeric(24,10) NOT NULL CHECK (rate > 0),
  effective_date date NOT NULL,
  source text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_currency <> to_currency),
  UNIQUE (legal_entity_id, from_currency, to_currency, effective_date)
);
CREATE INDEX IF NOT EXISTS exchange_rates_lookup_idx
  ON exchange_rates(legal_entity_id, from_currency, to_currency, effective_date DESC) WHERE status='active';
DROP TRIGGER IF EXISTS countries_set_updated_at ON countries;
CREATE TRIGGER countries_set_updated_at BEFORE UPDATE ON countries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS currencies_set_updated_at ON currencies;
CREATE TRIGGER currencies_set_updated_at BEFORE UPDATE ON currencies FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS units_of_measure_set_updated_at ON units_of_measure;
CREATE TRIGGER units_of_measure_set_updated_at BEFORE UPDATE ON units_of_measure FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS exchange_rates_set_updated_at ON exchange_rates;
CREATE TRIGGER exchange_rates_set_updated_at BEFORE UPDATE ON exchange_rates FOR EACH ROW EXECUTE FUNCTION set_updated_at();
