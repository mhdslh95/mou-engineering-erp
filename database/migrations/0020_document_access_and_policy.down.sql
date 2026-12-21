ALTER TABLE documents DROP COLUMN IF EXISTS retention_until;
DROP TABLE IF EXISTS document_policies;
DROP TABLE IF EXISTS document_access_links;
DROP TABLE IF EXISTS document_shares;
