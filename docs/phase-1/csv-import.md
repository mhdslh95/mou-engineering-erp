# CSV import of master data

`POST /imports/:kind/preview` and `POST /imports/:kind/commit` for
`parties`, `catalog-items`, and `employees`. The CSV is sent as text in the
JSON body (`legalEntityId`, `csv`); no upload library and no CSV dependency —
a small parser handles quoted fields, commas and newlines inside fields, and
escaped quotes, and one bad row never rejects the whole file.

Preview returns total/valid/invalid counts and a per-row result with the
source line number and a specific error (missing field, invalid enum/email,
duplicate code inside the file, or a code that already exists in the entity).
Commit re-analyzes, saves only valid rows in one transaction, and writes one
`import.committed` audit event with kind, totals, and created ids.

Limits: 1 MiB and 1000 data rows; exceeding either is a clear 413.
Permissions follow the owning module: parties and catalog use
`master_data.write` (there is no `parties.write`/`catalog.write` key in the
catalog), employees use `employees.write`. Entity isolation applies to the
existing-code check and to every insert.

Headers: parties `code,partyType,nameAr,nameEn,roles[,taxId]` (roles separated
by `;`); catalog `itemType,code,nameAr,nameEn,category[,specification]`;
employees `code,nameAr,nameEn[,jobTitle,email,phone]`.

Decision for Mo: confirm the 1 MiB / 1000-row limits, and whether duplicate
codes should ever update existing rows instead of being rejected (currently
rejected, never overwritten).
