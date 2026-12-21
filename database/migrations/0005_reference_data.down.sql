DROP TRIGGER IF EXISTS exchange_rates_set_updated_at ON exchange_rates;
DROP TRIGGER IF EXISTS units_of_measure_set_updated_at ON units_of_measure;
DROP TRIGGER IF EXISTS currencies_set_updated_at ON currencies;
DROP TRIGGER IF EXISTS countries_set_updated_at ON countries;
DROP TABLE IF EXISTS exchange_rates;
DROP TABLE IF EXISTS units_of_measure;
DROP TABLE IF EXISTS currencies;
DROP TABLE IF EXISTS countries;
DROP INDEX IF EXISTS parties_tax_id_idx;
DROP INDEX IF EXISTS party_contacts_one_primary_idx;
-- legal_entities_code_unique_idx is intentionally not recreated: it duplicated
-- the UNIQUE constraint on legal_entities.code from migration 0001.
