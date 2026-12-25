ALTER TABLE numbering_rules DROP CONSTRAINT IF EXISTS numbering_rules_document_type_check;
ALTER TABLE numbering_rules ADD CONSTRAINT numbering_rules_document_type_check
  CHECK (document_type IN ('project','document','task','purchase_request','purchase_order','purchase_order_receipt','invoice','journal_entry','generic'));
INSERT INTO numbering_rules(id,legal_entity_id,project_id,document_type,prefix,padding,next_value,reset_period,status,created_by,updated_by)
SELECT gen_random_uuid(), e.id, NULL, d.document_type, d.prefix, 4, 1, 'yearly', 'active', 'system', 'system'
FROM legal_entities e
CROSS JOIN (VALUES ('purchase_request','PR-{YYYY}-'),('purchase_order','PO-{YYYY}-'),('purchase_order_receipt','GR-{YYYY}-')) AS d(document_type,prefix)
WHERE NOT EXISTS (SELECT 1 FROM numbering_rules r WHERE r.legal_entity_id=e.id AND r.document_type=d.document_type AND r.project_id IS NULL);
