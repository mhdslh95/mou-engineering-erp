DROP TRIGGER IF EXISTS catalog_items_set_updated_at ON catalog_items;
DROP TABLE IF EXISTS catalog_items;
-- Restoring uuid can fail if global reference audit rows use codes such as EG;
-- delete or remap those audit rows deliberately before running this down step.
ALTER TABLE audit_events ALTER COLUMN entity_id TYPE uuid USING entity_id::uuid;
