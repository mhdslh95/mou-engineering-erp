-- Purchase requests: draft, submit for workflow approval, decision status.
-- No payments, invoices, journal entries, or balances in this slice.
CREATE TABLE IF NOT EXISTS purchase_requests (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_number text,
  requested_by text NOT NULL,
  cost_center_id uuid,
  project_id uuid,
  site_id uuid,
  supplier_party_id uuid,
  description text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  required_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','rejected','returned','cancelled')),
  workflow_instance_id uuid REFERENCES workflow_instances(id),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, document_number)
);
CREATE INDEX IF NOT EXISTS purchase_requests_entity_idx
  ON purchase_requests(legal_entity_id, status, created_at);
