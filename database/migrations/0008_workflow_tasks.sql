DO $$
BEGIN
  BEGIN ALTER TABLE document_versions RENAME CONSTRAINT document_versions_document_id_version_number_key TO document_versions_version_number_unique;
  EXCEPTION WHEN undefined_object THEN NULL; END;
  BEGIN ALTER TABLE document_versions RENAME CONSTRAINT document_versions_document_id_sha256_key TO document_versions_sha256_unique;
  EXCEPTION WHEN undefined_object THEN NULL; END;
END $$;
CREATE TABLE IF NOT EXISTS workflow_tasks (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  project_id uuid REFERENCES projects(id),
  site_id uuid REFERENCES sites(id),
  party_id uuid REFERENCES parties(id),
  document_id uuid REFERENCES documents(id),
  title_ar text NOT NULL,
  title_en text NOT NULL,
  description text,
  assignee_id text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','blocked','done','cancelled')),
  due_at timestamptz,
  completed_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS task_comments (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  task_id uuid NOT NULL REFERENCES workflow_tasks(id),
  body text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  recipient_id text NOT NULL,
  task_id uuid REFERENCES workflow_tasks(id),
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workflow_tasks_scope_idx ON workflow_tasks(legal_entity_id,status,assignee_id,due_at);
CREATE INDEX IF NOT EXISTS workflow_tasks_project_idx ON workflow_tasks(project_id,status);
CREATE INDEX IF NOT EXISTS task_comments_task_idx ON task_comments(task_id,created_at);
CREATE INDEX IF NOT EXISTS notifications_recipient_idx ON notifications(legal_entity_id,recipient_id,read_at,created_at DESC);
DROP TRIGGER IF EXISTS workflow_tasks_set_updated_at ON workflow_tasks;
CREATE TRIGGER workflow_tasks_set_updated_at BEFORE UPDATE ON workflow_tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
