-- Purchase orders built from approved purchase requests only.
CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_number text,
  purchase_request_id uuid NOT NULL REFERENCES purchase_requests(id),
  supplier_party_id uuid NOT NULL,
  currency text NOT NULL,
  total numeric(18,2) NOT NULL CHECK (total > 0),
  notes text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','cancelled')),
  created_by text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, document_number)
);
CREATE INDEX IF NOT EXISTS purchase_orders_entity_idx
  ON purchase_orders(legal_entity_id, status, created_at);
