CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  actor_id text NOT NULL,
  employee_id uuid REFERENCES employees(id),
  display_name_ar text NOT NULL,
  display_name_en text NOT NULL,
  email text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_actor_unique UNIQUE (legal_entity_id, actor_id),
  CONSTRAINT user_profiles_employee_unique UNIQUE (legal_entity_id, employee_id)
);
CREATE INDEX IF NOT EXISTS user_profiles_scope_idx ON user_profiles(legal_entity_id,status);
DROP TRIGGER IF EXISTS user_profiles_set_updated_at ON user_profiles;
CREATE TRIGGER user_profiles_set_updated_at BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
