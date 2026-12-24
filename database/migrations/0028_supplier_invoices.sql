-- Supplier invoices recorded against issued purchase orders.
CREATE TABLE IF NOT EXISTS supplier_invoices (
  id uuid PRIMARY KEY,
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  document_number text,
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id),
  supplier_invoice_number text NOT NULL,
  invoice_date date NOT NULL,
  due_date date,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','void')),
  void_reason text,
  created_by text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, document_number),
  UNIQUE (legal_entity_id, supplier_invoice_number)
);
CREATE INDEX IF NOT EXISTS supplier_invoices_entity_idx
  ON supplier_invoices(legal_entity_id, purchase_order_id, status, created_at);
