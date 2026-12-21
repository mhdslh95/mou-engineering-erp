-- P1-05.2/P1-05.4 integrity follow-up: date ordering that the API cannot bypass, plus an index
-- for the participant expiry sweep.
ALTER TABLE project_participants ADD CONSTRAINT project_participants_date_order
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on);
ALTER TABLE project_phases ADD CONSTRAINT project_phases_actual_date_order
  CHECK (actual_end IS NULL OR actual_start IS NULL OR actual_end >= actual_start);
CREATE INDEX IF NOT EXISTS project_participants_expiry_idx
  ON project_participants(ends_on) WHERE status='active' AND ends_on IS NOT NULL;
