CREATE TABLE IF NOT EXISTS purchase_order_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL REFERENCES legal_entities(id),
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id),
  document_number text,
  received_on date NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'received',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS purchase_order_receipt_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL,
  receipt_id uuid NOT NULL REFERENCES purchase_order_receipts(id) ON DELETE CASCADE,
  line_no int NOT NULL,
  purchase_order_line_id uuid NOT NULL REFERENCES purchase_order_lines(id),
  quantity numeric(18,4) NOT NULL CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS purchase_order_receipts_entity_order_idx ON purchase_order_receipts (legal_entity_id, purchase_order_id);
CREATE INDEX IF NOT EXISTS purchase_order_receipt_lines_receipt_idx ON purchase_order_receipt_lines (receipt_id);
CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_receipts_doc_number_idx ON purchase_order_receipts (legal_entity_id, document_number) WHERE document_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_receipts_active_idx ON purchase_order_receipts (purchase_order_id) WHERE status = 'received';
