DROP INDEX IF EXISTS audit_events_scope_idx;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
