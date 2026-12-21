DROP INDEX IF EXISTS project_participants_expiry_idx;
ALTER TABLE project_phases DROP CONSTRAINT IF EXISTS project_phases_actual_date_order;
ALTER TABLE project_participants DROP CONSTRAINT IF EXISTS project_participants_date_order;
