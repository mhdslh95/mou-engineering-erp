DROP INDEX IF EXISTS purchase_order_receipts_active_idx;
CREATE INDEX IF NOT EXISTS purchase_order_receipts_order_status_idx
  ON purchase_order_receipts (purchase_order_id, status);
