ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('task.assigned','task.status_changed','task.updated','task.comment'));
CREATE INDEX IF NOT EXISTS audit_events_scope_idx ON audit_events(legal_entity_id,entity_type,action,created_at DESC);
