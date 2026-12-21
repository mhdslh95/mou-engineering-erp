-- No FK here: failed operations must be recordable even when the attempted legal entity does not exist.
ALTER TABLE offline_operations ADD COLUMN IF NOT EXISTS legal_entity_id uuid;
ALTER TABLE sync_conflicts ADD COLUMN IF NOT EXISTS legal_entity_id uuid;
ALTER TABLE sync_conflicts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS legal_entity_id uuid REFERENCES legal_entities(id);

UPDATE offline_operations
SET legal_entity_id = (payload->>'legalEntityId')::uuid
WHERE legal_entity_id IS NULL AND payload->>'legalEntityId' IS NOT NULL;
UPDATE sync_conflicts
SET legal_entity_id = (client_payload->>'legalEntityId')::uuid
WHERE legal_entity_id IS NULL AND client_payload->>'legalEntityId' IS NOT NULL;

CREATE INDEX IF NOT EXISTS offline_operations_status_created_idx
  ON offline_operations(status, created_at);
CREATE INDEX IF NOT EXISTS offline_operations_legal_entity_status_created_idx
  ON offline_operations(legal_entity_id, status, created_at);
-- Preflight: fail with an actionable message instead of a raw unique-index
-- error when legacy data contains duplicate conflicts for one operation.
-- Inspect duplicates with:
--   SELECT operation_id, count(*) FROM sync_conflicts
--   GROUP BY operation_id HAVING count(*) > 1;
-- Resolve/merge duplicates deliberately (keep the open or latest reviewed
-- conflict and archive the rest in audit notes) before re-running.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM sync_conflicts GROUP BY operation_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'sync_conflicts contains duplicate operation_id rows; inspect and clean duplicates before applying unique index';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS sync_conflicts_operation_id_unique_idx
  ON sync_conflicts(operation_id);
CREATE INDEX IF NOT EXISTS sync_conflicts_legal_entity_status_idx
  ON sync_conflicts(legal_entity_id, status, created_at);
CREATE INDEX IF NOT EXISTS audit_events_legal_entity_idx
  ON audit_events(legal_entity_id, created_at);
CREATE INDEX IF NOT EXISTS projects_legal_entity_status_idx
  ON projects(legal_entity_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS branches_legal_entity_idx
  ON branches(legal_entity_id, code);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS legal_entities_set_updated_at ON legal_entities;
CREATE TRIGGER legal_entities_set_updated_at BEFORE UPDATE ON legal_entities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS branches_set_updated_at ON branches;
CREATE TRIGGER branches_set_updated_at BEFORE UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS projects_set_updated_at ON projects;
CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS sites_set_updated_at ON sites;
CREATE TRIGGER sites_set_updated_at BEFORE UPDATE ON sites
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS offline_operations_set_updated_at ON offline_operations;
CREATE TRIGGER offline_operations_set_updated_at BEFORE UPDATE ON offline_operations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS sync_conflicts_set_updated_at ON sync_conflicts;
CREATE TRIGGER sync_conflicts_set_updated_at BEFORE UPDATE ON sync_conflicts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
