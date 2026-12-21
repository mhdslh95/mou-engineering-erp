DROP TRIGGER IF EXISTS departments_set_updated_at ON departments;
DROP TABLE IF EXISTS departments;
ALTER TABLE branches DROP COLUMN IF EXISTS version;
ALTER TABLE branches DROP COLUMN IF EXISTS status;
ALTER TABLE legal_entities DROP COLUMN IF EXISTS version;
ALTER TABLE legal_entities DROP COLUMN IF EXISTS status;
DROP INDEX IF EXISTS offline_operations_entity_idempotency_unique_idx;
-- Restoring the old global unique constraint can fail if the same key was
-- legitimately reused under different legal entities; clean those first.
ALTER TABLE offline_operations
  ADD CONSTRAINT offline_operations_idempotency_key_key UNIQUE (idempotency_key);
