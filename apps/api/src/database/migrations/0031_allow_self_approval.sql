ALTER TABLE legal_entities ADD COLUMN IF NOT EXISTS allow_self_approval boolean NOT NULL DEFAULT false;
