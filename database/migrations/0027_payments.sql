-- Internal payment records against issued purchase orders. Recording only:
-- no payment provider, gateway, or real money movement.
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_number text,
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  paid_on date NOT NULL,
  method text NOT NULL,
  reference text,
  status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','void')),
  void_reason text,
  created_by text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, document_number)
);
CREATE INDEX IF NOT EXISTS payments_entity_idx
  ON payments(legal_entity_id, purchase_order_id, created_at);
