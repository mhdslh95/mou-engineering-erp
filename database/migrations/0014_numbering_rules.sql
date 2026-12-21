CREATE TABLE IF NOT EXISTS numbering_rules (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  project_id uuid REFERENCES projects(id),
  document_type text NOT NULL CHECK (document_type IN ('project','document','task','purchase_request','invoice','journal_entry','generic')),
  prefix text NOT NULL,
  padding integer NOT NULL DEFAULT 6 CHECK (padding BETWEEN 1 AND 12),
  next_value bigint NOT NULL DEFAULT 1 CHECK (next_value > 0),
  reset_period text NOT NULL DEFAULT 'never' CHECK (reset_period IN ('never','yearly','monthly')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS numbering_rules_scope_unique_idx
  ON numbering_rules(legal_entity_id, COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid), document_type)
  WHERE status='active';
DROP TRIGGER IF EXISTS numbering_rules_set_updated_at ON numbering_rules;
CREATE TRIGGER numbering_rules_set_updated_at BEFORE UPDATE ON numbering_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
