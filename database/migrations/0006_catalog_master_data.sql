-- Global reference records are identified by codes (EG, EGP), so audit
-- entity_id must be text rather than uuid. Existing UUID values cast cleanly.
ALTER TABLE audit_events ALTER COLUMN entity_id TYPE text USING entity_id::text;

CREATE TABLE IF NOT EXISTS catalog_items (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  item_type text NOT NULL CHECK (item_type IN ('material','equipment_type','trade')),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  category text NOT NULL,
  unit_id uuid REFERENCES units_of_measure(id),
  specification text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, item_type, code)
);
CREATE INDEX IF NOT EXISTS catalog_items_scope_idx
  ON catalog_items(legal_entity_id, item_type, status, category, code);
DROP TRIGGER IF EXISTS catalog_items_set_updated_at ON catalog_items;
CREATE TRIGGER catalog_items_set_updated_at BEFORE UPDATE ON catalog_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
