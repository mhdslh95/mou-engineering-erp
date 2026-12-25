DROP INDEX IF EXISTS purchase_order_receipts_order_status_idx;
-- Restoring the old one-active-receipt rule only works when no purchase order has
-- more than one active receipt; duplicates must be resolved first.
CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_receipts_active_idx
  ON purchase_order_receipts (purchase_order_id) WHERE status = 'received';
