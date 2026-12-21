# Phase 1 — First Vertical Slice: Projects & Sites

Branch: `phase/1-projects-sites-vertical` → PR to `develop`. No merge to `main`, no deployment, no cloud resources or providers.

## Delivered

- npm-workspaces monorepo: `apps/web`, `apps/api`, `packages/contracts`, `database/migrations`, `docs`, `tests`.
- Fixed stack: React + TypeScript strict, Tailwind + shadcn/ui-style components + Lucide, Node + NestJS modular monolith, PostgreSQL.
- First complete vertical module: legal entities/branches reference data, projects, and sites from PostgreSQL migration → NestJS API → React Arabic RTL UI.
- Project/site create, list/search, update with optimistic version checks, project archive, audit events.
- Offline foundation: client operation IDs, idempotency keys, local queue, sync endpoint, duplicate detection, version-conflict records, and explicit keep-server/apply-client resolution. Full field operation remains Phase 2.
- Temporary local actor headers (`x-actor-id`, `x-actor-role`) enforce a server-side viewer write block until the identity module is built. This is not production authentication.

## Local run

Prerequisite: a local PostgreSQL database you control. No provider or resource is created by these commands.

```bash
npm install
cp .env.example .env # set local DATABASE_URL only; never commit .env
npm run db:migrate
npm run db:seed
npm run dev:api
npm run dev:web
```

API: `http://localhost:3000/api/v1`  
Swagger: `http://localhost:3000/api/docs`  
Web: `http://localhost:5173`

## Verification

```bash
npm run typecheck
npm test
npm run build
```

GitHub Actions CI runs `npm ci`, shared-contract build, typecheck, tests, and build on every PR to `develop`. API tests run the real migration and repository/service logic against `pg-mem` (in-memory PostgreSQL-compatible test database), covering project/site persistence, version updates, offline DTO validation and batch limits, per-operation failure isolation, idempotent replay with stored conflict/failed status, conflict recording/resolution, and viewer write denial. Web tests cover Arabic UI rendering, the offline queue, and HTTP-error versus network-failure classification: only fetch rejections enter the offline queue; HTTP errors are shown with the server message.

## Boundaries and next Phase 1 work

- D-08, D-09, and D-12 remain phase decisions, not assumptions.
- Next: real identity/sessions/permissions, organization/master-data expansion, documents, workflow, and broader acceptance tests.
- No production deployment or provider selection is included.


## Review-hardening PR

- Nest feature modules: `DatabaseModule` (global, exports `DatabaseService`), `ProjectsModule` (exports `ProjectsService`), `OfflineModule` (imports `ProjectsModule`, exports `OfflineService`), and `HealthModule`.
- Legal-entity isolation: branches, projects, sites, offline operations/conflicts, and audit events are scoped by `legalEntityId`; project branch assignment and site project ownership are checked against that entity in SQL/service logic.
- Production safety: temporary `x-actor-*` headers are rejected in `staging`/`production`, actor resolution falls back to viewer there, and Swagger is disabled outside development-like environments.
- Migration `0002_review_hardening.sql` adds legal-entity scope columns, `offline_operations(status, created_at)`, a unique index on `sync_conflicts(operation_id)`, supporting entity/status indexes, `sync_conflicts.updated_at`, and `updated_at` triggers for legal entities, branches, projects, sites, offline operations, and sync conflicts.
- API tests use a real PostgreSQL service in CI through `TEST_DATABASE_URL`, with an isolated schema per setup, full migrations, concurrent idempotency replay, failed-operation persistence, audit assertions, and rollback verification. Without `TEST_DATABASE_URL`, local tests fall back to `pg-mem` and the rollback-only test is skipped because pg-mem does not implement transaction rollback.
- Web UI now selects legal entity, branch, project status, and site status explicitly; archive/resolve errors are shown to the user; stats icons are typed without `@ts-expect-error`.


## Organization master data and review notes

- Organization vertical slice: legal entities, branches, and departments with create/list/update/archive, optimistic versions, legal-entity scoping, audit events, API DTO validation, and Arabic RTL UI forms/lists.
- **Important security boundary:** the client-supplied `legalEntityId` filter is data **scoping**, not access control. It prevents accidental cross-entity mixing in queries, but it does not prove the caller is authorized for that entity. When the identity/session module is built, the authorized legal entity (and branch/project/site scopes) must come from the authenticated session and server-side permissions; client values may only select among scopes the session already grants.
- Offline batches isolate every operation, including validation failures before duplicate lookup; a missing-field operation returns/records `failed` and later operations still run.
- Idempotency uniqueness is composite `(legal_entity_id, idempotency_key)` from migration `0003_organization_and_idempotency_scope.sql`, so the same client key can be reused under different legal entities.
- Creating a project with a nonexistent legal entity returns HTTP 400 with a clear message instead of a database 500.
- Before applying the `sync_conflicts(operation_id)` unique index to a database that may contain legacy duplicates, run:
  `SELECT operation_id, count(*) FROM sync_conflicts GROUP BY operation_id HAVING count(*) > 1;`
  Deliberately resolve/merge duplicates first (keep the open or latest reviewed conflict; preserve the rest in audit notes). Migrations 0002/0003 include a preflight check that fails with an actionable message if duplicates remain.


## Parties, contacts, and review fixes

- Parties & Contacts vertical slice: parties scoped by legal entity, company/person type, multiple roles, tax ID, optimistic versions, archive, audit, contacts with a single primary contact maintained transactionally, DTO validation, and Arabic RTL UI.
- All `legalEntityId` query parameters are UUID-validated before database access; malformed values return HTTP 400 instead of 500.
- Duplicate codes for legal entities, branches, departments, and parties return HTTP 409 with a clear message.
- A legal entity with branches, departments, or projects cannot be archived; the API returns HTTP 409 with dependency counts until Mo approves another policy.
- Migration 0003 finds legacy single-column unique constraints on `offline_operations.idempotency_key` through `pg_constraint` instead of relying only on a fixed constraint name.
- Legacy offline rows with `legal_entity_id IS NULL` are not protected by the composite unique index because PostgreSQL treats NULLs as distinct; backfill or clean them before relying on uniqueness for those rows.


## Reference data and review fixes

- PostgreSQL partial unique index guarantees one active primary contact per party: `party_contacts(party_id) WHERE is_primary AND status='active'`.
- Removed duplicate `legal_entities_code_unique_idx` from migration 0004; migration 0005 drops it on databases that already applied the earlier draft, and the down migration intentionally does not recreate it because `legal_entities.code` already has UNIQUE from 0001.
- `listParties`/`getParty` aggregate roles with `json_agg` in one query instead of N+1 role queries.
- `legalEntityId` UUID validation is centralized in `apps/api/src/common/legal-entity-id.ts` and used by Projects, Organization, Offline, Parties, and Reference controllers.
- **tax_id decision:** `parties.tax_id` is intentionally not unique. The same real-world party may appear under multiple legal entities/roles, identifiers differ by country, and imported/legacy values may repeat. It is indexed for lookup and duplicate review, but duplicate tax_id alone does not block creation.
- Reference Data vertical: countries, currencies, units of measure, and legal-entity-scoped exchange rates with effective dates, duplicate 409 handling, audit for exchange rates, DTO validation, and Arabic RTL UI.


## Catalog and reference-data completion

- Exchange rates and global reference data (countries, currencies, units) support PATCH update and archive with optimistic versions.
- Global reference changes are audited with `legal_entity_id = NULL`; migration 0006 changes `audit_events.entity_id` to text so code-identified records such as EG/EGP can be audited.
- Exchange-rate effective dates use `@IsDateString`, so impossible dates such as 2026-13-45 return validation 400 instead of database 500.
- Seed includes Egypt and regional countries, EGP plus nine major/regional currencies, and basic construction units so the UI has usable reference data after `npm run db:seed`.
- Backlog P1-04.3a records logical exchange-rate validation before financial calculations: pair-specific reasonable bounds, deviation from latest/inverse rate, and human review for outliers.
- Catalog vertical: entity-scoped materials, equipment types, and trades with category, optional unit, specification, duplicate-code 409, version/archive/audit, DTO validation, and Arabic RTL UI.


## Documents metadata and seed separation

- Seeds are separated: `npm run db:seed` / `db:seed:reference` loads only reference data and is safe for real environments. Demo company/branch/project/site data loads only through `db:seed:demo` with explicit `ALLOW_DEMO_SEED=true` on a disposable demo database.
- Catalog creation/update requires an active unit when `unitId` is supplied; archived units are rejected.
- Catalog `itemType` filter validates against material/equipment_type/trade and returns HTTP 400 for invalid values.
- **Exchange-rate correction policy:** do not silently rewrite a rate that may have been used. Archive the incorrect rate and create a new corrected rate with its effective date/source; PATCH is for metadata/status correction before use, while financial correction history remains explicit.
- Documents Metadata vertical: entity-scoped documents linked optionally to project/site/party, reference-code uniqueness, version/archive/audit, immutable document version metadata with file name/MIME/size/SHA-256/storage key, duplicate-hash 409, DTO validation, and Arabic RTL UI. Binary storage provider/upload remains a later approved integration; this slice does not create storage resources.


## Workflow tasks and notifications

- Document version unique conflicts are distinguished by PostgreSQL `error.constraint` (`document_versions_version_number_unique` vs `document_versions_sha256_unique`), not by stringifying the error.
- Workflow vertical: entity-scoped tasks optionally linked to project/site/party/document, assignee/priority/due date, controlled status transitions, optimistic version/audit, comments, and in-app notifications for assignment/status/comment with mark-read. External email/push delivery remains a later approved provider integration; no provider or resources are created.


## Notification privacy and audit/search

- Notification list/mark-read are bound to the authenticated actor ID from the server context, never a client-supplied recipient ID. Self-notifications are suppressed, and assignment plus status changes in one task update produce one merged `task.updated` notification.
- `notifications.type` is constrained to task.assigned/task.status_changed/task.updated/task.comment.
- Task comments are recorded in `audit_events` as `task_comment.created`.
- Audit/Search vertical: entity-scoped audit-event list with entity/action/actor filters, and master search across projects, parties, catalog items, documents, and workflow tasks. Search requires at least two characters and does not cross legal-entity scope.


## Audit pagination, safe search, and employees

- Audit events support from/to date filters and offset pagination (`limit` capped at 100, `offset`, `total`) instead of a fixed LIMIT.
- Master search escapes `!`, `%`, and `_` in user input and uses `ILIKE ... ESCAPE '!'`, so wildcard-only searches do not return everything. Sites and employees are included in unified search.
- Employees vertical: entity-scoped basic employee master data with optional branch/department scope validation, unique code, job title/contact, version/archive/audit, DTO validation, and Arabic RTL UI. Payroll/HR lifecycle remains Phase 4.


## Roles and permissions foundation

- Entity-scoped roles with a fixed permission-key catalog, unique role code, version/archive/audit, and DTO validation.
- Role assignments bind an actor ID to a role, optionally scoped to a project/site, with duplicate active assignment protection and archive.
- Permission check is bound to the server actor ID and legal-entity/project/site scope. This is the authorization data foundation; real identity/session and the D-08 role/financial-limit/separation-of-duties matrix remain pending owner decisions before enforcement replaces temporary actor headers.


## Review fixes and user profiles

- Employee department scope now requires the department to have no branch or the same branch selected for the employee.
- All list/unified searches share `escapeLike`/`containsPattern` and `ILIKE ... ESCAPE '!'`.
- Audit pagination computes `COUNT(*)` only on the first page (`offset=0`); later pages return `total: null` for the client to retain the first-page total.
- User Profiles vertical: entity-scoped actor profile optionally linked to an employee, unique actor/employee per entity, version/archive/audit, DTO validation, and Arabic RTL UI. Credentials/session remain a later identity integration; no secrets are stored.


## Permission enforcement and cost centers

**Important history:** Roles/permissions/user profiles in PR #12 were data structures only and were **not enforced** until this PR. This PR registers `PermissionGuard` globally in `AppModule`, annotates controllers with the required permission, resolves the actor through an active `user_profiles` row, and derives authorization solely from active `role_assignments`. The client no longer sends `x-actor-role`, and no server code trusts a client-supplied role.

Development still uses `x-actor-id` only as an identity assertion selecting the profile; it is not production authentication. Staging/production reject that assertion, so a verified session/SSO principal must replace it before production enablement. Bootstrap is fail-closed by default: an entity/global scope with no active user profiles is denied unless `ALLOW_PERMISSION_BOOTSTRAP=true` is explicitly set in a non-production-like environment. The flag is ignored in staging/production and must be turned off immediately after creating the initial administrator profile/role. `permissions/check` uses the resolved actor identity, never a client-supplied actor ID.

Archiving a role with active assignments is blocked with HTTP 409 and `activeAssignments` count.

Cost Centers vertical: entity-scoped cost centers optionally linked to a project/department, unique code, scope validation, version/archive/audit, DTO validation, permission enforcement, and Arabic RTL UI.



## Numbering rules

Entity-scoped numbering rules by document type and optional project, with prefix/padding/next value/reset-period metadata, one active rule per scope/type, version/archive/audit, DTO validation, permission enforcement, Arabic RTL UI, and atomic generation (`UPDATE ... next_value=next_value+1 RETURNING`) so concurrent callers cannot receive the same number. Reset-period execution is metadata only until scheduled period-close rules are approved.


Permission guard notes: entity IDs are validated with the strict shared UUID helper before database queries. Audit `actor_role` records the resolved `profile:<profileId>` when available, otherwise `permission:<permissionUsed>`, instead of a guessed admin/project-manager/viewer role. `HealthController` intentionally has no permission requirement so liveness checks remain public. `GET /legal-entities` is not yet filtered by the actor's authorized entities; that filtering must be added when real identity/session is built. `POST /notifications/:id/read` intentionally requires `tasks.read` (not `tasks.write`) because marking one's own notification read is a personal inbox action, still bound to the resolved actor.


Audit contract: `audit_events.actor_role` is not a role name. New permission-enforced writes store `profile:<uuid>` when the actor resolves to a user profile, otherwise `permission:<key>` for the permission used (for example `permission:projects.write`). Consumers must parse the prefix and must not treat the value as `admin`, `project_manager`, or `viewer`. Environment safety is fail-closed: only `NODE_ENV=development` or `NODE_ENV=test` are non-production-like; missing, `prod`, `qa`, `staging`, `production`, and every other value are production-like, disabling the development identity assertion and permission bootstrap flag.


## Deferred backlog (Numbering Rules review notes)

Deferred, not implemented yet: a dedicated permission for number generation; an administrative reset path for `next_value`; HTTP 409 instead of 404 when generating from an archived rule; generate/archive/edit buttons in the UI plus clearing the form after save.

## Exchange-rate logical validation

Exchange rates are sanity-checked before financial use: rate must be within [0.000001, 1000000]; a new/updated rate deviating more than 25% from the latest active same-pair rate or the inverse-pair implied rate is rejected with HTTP 409 (`exchange_rate_outlier`) unless the caller resends with `confirmOutlier=true` after human review. Correction policy remains archive + create-new.


## Exchange-rate outlier audit, backdating, and audit export

Confirmed outliers are audited with distinct actions `exchange_rate.created_outlier` / `exchange_rate.updated_outlier`; the snapshot carries `outlier: {confirmOutlier, deviation, referenceLabel, referenceValue}` so the exception path is traceable. Deviation is checked against the nearest active same-pair and inverse-pair rates both before and after the effective date, closing the backdating anchor hole. Exactly 25.0% deviation passes (rejection is strictly `> 0.25`).

Audit export: `GET /audit-events/export.csv` requires `audit.read`, is legal-entity scoped (plus global rows), supports the same filters as the audit list, caps at 1000 rows, and returns CSV with quoted/escaped fields.


CSV export hardening: cells starting with `=`, `+`, `-`, `@`, tab, or CR are prefixed with `'` before quoting (formula-injection defense); lines use CRLF (RFC 4180); truncation at 1000 rows is explicit via `X-Total-Count`/`X-Truncated` headers and a final truncation row; each export is itself audited as `audit.exported` with filters and row count. `EXCHANGE_RATE_MAX` configures the exchange-rate upper bound (default 1000000).


CORS exposes `X-Total-Count` and `X-Truncated` so browser clients can read export truncation headers. The exchange-rate maximum is configuration only via `EXCHANGE_RATE_MAX` env (documented in `.env.example`); no `RATE_MAX` constant remains in code. Parties CSV export (`GET /parties/export.csv`, `master_data.read`) reuses the shared formula-injection-safe CSV cell helper, CRLF, 1000-row truncation headers/row, and audits itself as `parties.exported`.


Process note: the `EXCHANGE_RATE_MAX` config change reached `develop` outside the PR that documented it; from now on there are no direct commits to `develop` — every change goes through a PR. Parties export now uses SQL `LIMIT 1001` plus a separate `COUNT(*)` instead of loading all rows. Catalog CSV export (`GET /catalog-items/export.csv`) follows the same pattern and audits as `catalog.exported`.


Identity login (P1-03.1): local users with bcrypt password hashing (cost 12) and password policy, opaque access (15m) + refresh (30d) sessions stored hashed, session/device list and revoke, password change/reset revoking all sessions, forgot-password via internal outbox only (no real email), local TOTP enrolment/verification with bcrypt-hashed recovery codes, mandatory TOTP enrolment flag for admin (roles.manage) users. Google SSO deferred. Development x-actor-id remains dev-only and rejected in staging/production.
Backlog (optional, non-blocking): catalog export unit_id as code/name instead of UUID; export COUNT+LIMIT Promise.all consistency under concurrent writes.


Identity hardening: session scope (`full`/`totp_enrolment`) enforced in the guard — admin users without TOTP never receive a full session; enrolment tokens may only verify TOTP or manage sessions. Argon2id replaces bcryptjs. Login lockout per user and per IP with `user.login_failed` audit, forgot-password rate limit, TOTP replay protection via `totp_last_counter`, TOTP secret and reset-token payload encrypted with `TOTP_ENCRYPTION_KEY`, reset audited as `user.password_reset`, same-password change/reset rejected, `last_seen_at` updated on token resolution. Warning: never reuse a retired user's `actorId` for a new user — role assignments and audit history are keyed by it.


Pre-production identity notes: startup fails in production-like environments when `TOTP_ENCRYPTION_KEY` is missing/default; forgot-password always returns `accepted:true` (rate limit applied silently) so it never leaks account existence; per-IP lockout requires `TRUST_PROXY=true` behind a trusted reverse proxy, otherwise all users share the proxy IP; `cleanupAuthTables()` prunes stale login attempts/outbox/reset tokens and must be scheduled periodically before real operation.


## Authority scopes, delegation, and financial limits (P1-03.3 + P1-03.4)

Assignment scopes are complete: `role_assignments` now carries `project_id`, `site_id`, `branch_id`, `department_id`, and `cost_center_id` on top of `legal_entity_id`, and the guard filters on every one of them. A `NULL` scope column still means "whole entity" for that dimension; a non-null value narrows the assignment to that scope. The old `role_assignments_unique_idx` is replaced by `role_assignments_scope_unique_idx` so two active assignments may differ only by scope.

Permission delegation (`/authority/delegations`, `roles.manage` to write, `master_data.read` to list): a time-boxed grant from one actor to another for exactly one permission key, optionally narrowed to the same scope columns. The guard accepts a request when an active delegation matches the actor, the permission key, the requested scope, and `starts_at <= now() < ends_at`; revoking a delegation (`POST /authority/delegations/{id}/revoke`) takes effect on the next request. Delegation never widens scope: a delegation with `project_id` set does not authorize another project. Self-delegation and an end before the start are rejected.

Financial limits (`/authority/financial-limits`, `roles.manage`): a limit targets exactly one role or one actor in one legal entity and one currency (`max_amount`, `requires_second_approval`). An actor's effective limit is the highest active limit reached directly or through any active role assignment in that entity and currency; no matching limit means no authority to request spend. Limits are versioned, so concurrent edits conflict instead of silently overwriting.

Spend approval (`/authority/spend-approvals`, `master_data.write`): a request above the requester's effective limit is rejected at creation. Decisions enforce separation of duties: the requester can never approve their own request, the approver must hold a limit that covers the amount, and when the requester's limit requires second approval a distinct third actor must be recorded (`second_approver_id`) that differs from both the requester and the first approver. Every delegation, limit change, request, and decision is written to `audit_events`.

Not in this slice: wiring the spend-approval check into purchase orders and payments (they arrive with those modules), multi-currency conversion of limits, and a UI surface. `permission_delegations` and `financial_limits` remain configuration tables, with no notification fan-out yet.
