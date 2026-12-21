# Current Application Intake Checklist

## Evidence available at Phase 0 start

The master assignment states that `README.md`, `fonts.css`, `index.html`, and `styles.css` were preliminarily reviewed elsewhere. Their contents were not provided in this workspace, and they do not represent the full application.

No verified inventory of the current application's functions, data, attachments, users, integrations, or production environment is available yet. Therefore, no existing function is recorded as confirmed, missing, obsolete, or safe to replace.

## Required source package

Provide one of the following, read-only:

1. A GitHub repository containing the current engineering application, selected for Muse access, with owner/repository and the production/default branch; or
2. A complete source archive (ZIP) exported from the current application, including hidden configuration files that are safe to share and excluding secrets.

The package should include, where present:

- All HTML, CSS, JavaScript/TypeScript, templates, components, routes, and entry points.
- `package.json`, lockfiles, build configuration, lint/test configuration, and dependency list.
- Service worker, web app manifest, offline/sync code, and local database code.
- Backend/API source, route definitions, validation, authentication, and authorization logic.
- Database schema, migrations, seed/reference data, and entity-relationship documentation.
- File-upload, document, image, PDF, Excel, OCR, reporting, notification, and AI integration code.
- Hosting/deployment configuration with secret **names only**; never secret values.
- Fonts, icons, images, and asset licenses/ownership notes.
- Existing tests, fixtures, sample data, and known-defect lists.
- README, operating instructions, administrator/user guides, and change history.

## Required data inventory

Do not send production secrets or unrestricted personal/financial data in chat. Provide an inventory first, then agree on a secure transfer and minimization method.

- Data stores: server database, IndexedDB, localStorage, files, spreadsheets, cloud folders, email, or other systems.
- For each store: owner, location type, record counts, date range, attachment counts/sizes, update frequency, and export format.
- Schema/field dictionary, primary keys, relationships, status values, and audit/history fields.
- Sanitized representative samples for projects, buildings/sites, BOQ items, contracts, payment certificates, purchases, inventory, labor, equipment, documents, users/roles, and reports.
- Duplicate, orphan, incomplete, and manually corrected record examples.
- Attachment naming, versioning, retention, and link-to-record rules.
- Backup location, frequency, retention, and last successful restore test, if any.

## Required business evidence

- A recorded walkthrough or screenshots of every current screen and workflow.
- Roles and permission matrix as actually used.
- Approval chains and financial authority limits.
- Sample tender/BOQ, owner payment certificate, subcontractor payment certificate, variation/change order, purchase request/order, stock movement, daily site report, inspection/NCR, and management report.
- Chart of accounts, cost centers, tax/withholding/retention rules by country, currencies, and fiscal periods, reviewed by the responsible finance specialist.
- Contract templates, guarantee/insurance registers, claims, and handover/warranty records.
- Countries, branches, legal entities, joint ventures, languages, time zones, and reporting currency.
- Current pain points, workarounds, spreadsheets, and functions users consider indispensable.

## Access that may be needed later

Access is requested only when a phase requires it and through secure provider flows:

- Read-only current-application repository or source archive.
- Read-only staging/sandbox environment, if one exists.
- Sanitized database/export access for migration rehearsal.
- Object-storage inventory or read-only staging bucket for attachment rehearsal.
- Render/Neon/S3-compatible provider accounts only when evaluating or provisioning approved environments.
- Primavera P6/MS Project sample files for schedule import/export compatibility tests.
- DWG/BIM/Revit samples only for the later specialized integration phase.

## Intake acceptance

Phase 0 can be closed only after the source and data inventory are sufficient to produce:

- A function-by-function preservation map.
- A data/attachment migration map with counts and reconciliation rules.
- A gap list against the master assignment.
- Evidence-based architecture, cost, schedule, and risk estimates.
