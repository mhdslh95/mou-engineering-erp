CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id),
  line_no int NOT NULL,
  catalog_item_id uuid NULL,
  description text NOT NULL,
  unit_id uuid NULL,
  quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(18,4) GENERATED ALWAYS AS (round(quantity * unit_price, 4)) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (purchase_order_id, line_no)
);
CREATE INDEX IF NOT EXISTS purchase_order_lines_order_idx ON purchase_order_lines (purchase_order_id);
