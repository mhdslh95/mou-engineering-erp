# Numbering defaults

Formats: `PR-YYYY-0001`, `PO-YYYY-0001`, `GR-YYYY-0001` (prefix
`PR-{YYYY}-` etc., padding 4, yearly reset). The year is the Cairo
year at generation. `generate()` is a single atomic
`UPDATE ... RETURNING` on one row (row lock), resetting to 1 when the
period changes, so concurrent generations never duplicate and a new
year starts at 0001. Generation runs inside the document transaction,
so a rollback does not consume a number (no gaps).
`ensureDefaults` seeds the three rules per entity idempotently;
migration 0034 seeds existing entities and 0033 adds `last_period`.

`ensureDefaults` runs before rule lookup inside the document transaction in all three services, so a new legal entity gets its rules at its first document. Gaps are impossible because generation happens inside the same transaction as the document write; a rollback does not consume a number.

Migration 0034 also updates the `numbering_rules_document_type_check` constraint to include `purchase_order` and `purchase_order_receipt` before seeding.
