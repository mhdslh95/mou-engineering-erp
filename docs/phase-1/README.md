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


## Authority scopes, financial limits, delegation, and approval separation (P1-03.3 + P1-03.4)

Scope chain: legal entity → branch → department (unit) → project → site → operation. `role_assignments` now carries `branch_id` and `department_id` alongside `project_id` and `site_id`, and the unique active-assignment index covers all four. `PermissionGuard` matches every scope a request declares (`legalEntityId`, `branchId`, `departmentId`, `projectId`, `siteId` in the body or query) and fails closed: a grant scoped to a branch or project never covers a request that does not name that scope. Permission resolution lives in one place (`common/authority-sql.ts`) and is shared by the guard and the authority engine, so a rule cannot exist in one and be missing in the other.

Financial limits (`authority_limits`): a ceiling held either by a role or by one named actor — never both — for one operation (`document.approve`, `purchase.request`, `payment.release`, `contract.award`, `expense.approve`), one ISO currency, and one period (`per_transaction`, `per_day`, `per_month`), optionally scoped to branch/department/project/site. Active limits are unique per holder, operation, currency, and scope; updates use optimistic versions and archive instead of delete; every change is audited (`authority_limit.created|updated`). Period ceilings are cumulative: `per_day` and `per_month` usage sums the requester's pending and approved requests since the start of the UTC day or month, so a request that would cross the ceiling is refused even when each request alone fits.

Delegation (`authority_delegations` + `authority_delegation_permissions`): a time-boxed, scoped, written-reason handover of specific permission keys. It cannot exceed the delegator's own authority — every delegated key must be held by the delegator through a role assignment in a scope that covers the delegation, self-delegation is refused, windows are capped at 90 days, and re-delegating a delegated permission is refused, so no delegation chains exist in Phase 1. Delegations are re-evaluated at use time: the guard counts a delegated permission only while the window is open and the delegator still holds it, so revoking the delegator's role also revokes everything they handed out. A delegated financial limit is the delegator's own limit, never a larger one.

Approval separation (`authority_approvals`): every financial operation is requested, then decided by someone else. The request freezes an authority snapshot (evaluated limits, usage, level) at request time so a later role or limit change cannot retroactively justify a decision. Levels: `level_1` the requester's own limit covers the amount, `level_2` it exceeds the requester but another holder in the entity covers it, `level_3` it exceeds every limit in the entity and is created as `escalated`. Decisions: every decision requires `finance.approve`; `approve` additionally requires a limit at or above the amount, and a `level_3` approval additionally requires the owner tier (`roles.manage`). `reject` and `return` need a written reason. A scoped approver echoes the approval's branch/department/project/site in the decision body so the route guard can match them; the service always re-checks against the stored approval scope, so declaring a wider scope gains nothing. A requester can never decide their own request — enforced in the service (409 `segregation_of_duties`) and by the `authority_approvals_separation` database constraint, so bypassing the service still cannot self-approve. Actions are audited as `authority_approval.requested|approved|approved_escalated|rejected|returned`.

Endpoints: `GET|POST authority/limits`, `PATCH authority/limits/:id`, `POST authority/limits/:id/archive`, `GET|POST authority/delegations`, `POST authority/delegations/:id/revoke`, `GET authority/approvals`, `POST authority/approvals`, `POST authority/approvals/:id/decision`, `GET authority/check`. Limit and delegation management requires `roles.manage`; requesting requires `finance.request`; deciding requires `finance.approve`. Two permission keys were added: `finance.request` and `finance.approve`.

Notes and limits of this slice: Phase 1 has no financial documents yet, so this is the authority engine plus its management API; Phase 2 modules call `AuthorityService.evaluate` before writing, then `requestApproval`/`decide` for the approval path. The three-level tier policy (who may approve what, and the owner override for `level_3`) is a provisional default and an input to decision D-08, not a final policy. Amounts are compared per currency with no conversion; a limit in another currency does not cover the operation, and multi-currency conversion stays with the exchange-rate rules. The in-memory test fallback (`pg-mem`) cannot replace a named CHECK constraint in place, so the API test harness strips the permission-key constraint and the `char_length` checks for that path only; CI runs the complete migration on real PostgreSQL.

## Assignment scope vs. route parameters

A role assignment or a permission delegation can be narrowed to a branch, department, cost center, project, or site. Those dimensions are only evaluated on routes that accept the matching parameter (`legalEntityId` plus `projectId` / `siteId` / `branchId` / `departmentId` / `costCenterId`). Routes that do not accept the parameter resolve entity-wide assignments only, so an assignment scoped to a branch, department, or cost center does not authorize `/parties`, `/catalog-items`, or `/documents` until those endpoints carry the scope. Widening an endpoint means accepting the parameter and passing it through the guard, not only adding it to the DTO.

Authority hardening: cumulative ceilings are now enforced atomically — `requestApproval` takes a row lock on the holder's `(legal_entity, actor, operation, currency)` usage row (table `authority_usage_locks`) before it evaluates usage and inserts the request, so two parallel requests can never both pass a daily or monthly ceiling they jointly exceed. Delegation now requires an active user profile for the delegator as well as the delegate. The permission catalog is defined once in `@mou/contracts` (`PERMISSION_KEYS`) and the roles screen renders it as a labelled checklist, so `finance.request` and `finance.approve` are selectable in the UI. The three-level authority policy and the owner tier are recorded as a provisional decision input in `docs/greenfield-foundation/08-risks-and-owner-decisions.md` (§5), not only here.

## Project team, lifecycle phases, and dashboard (P1-05.2 + P1-05.4 + P1-05.5 backend)

`project_participants` records which party holds which role on a project (`client`, `consultant`, `contractor`, `subcontractor`, `supplier`, `funder`, `partner`) with an explicit period (`starts_on`, `ends_on`) and a status. Only one active row exists per project, party, and role; ending a participation sets `status='ended'` instead of deleting it, so history survives. A party must belong to the same legal entity as the project.

`project_phases` models the lifecycle without a rigid sequence: `sequence` orders phases and `parallel_group` lets several phases run at the same time (procurement and permits in one group, for example). Status is `planned`, `active`, `blocked`, `completed`, or `cancelled`, and planned/actual dates are separate so a slip is visible. Phase codes are unique per project, and every update is version-checked.

`GET /projects/{id}/dashboard` returns one read for the project page: participant totals with a per-role breakdown, phase totals by status and the number of parallel groups, non-archived sites, task totals with the open count, and the document count. Every number comes from the database, not from the client.

Not in this slice: project templates (they need the phase model to settle first, tracked as backlog), the dashboard UI in `apps/web`, and resource assignments with cost loading. Participants are not yet connected to the workflow approval engine; that arrives with procurement.

Project plan integrity (P1-05.2/05.4 follow-up): `project_participants` and `project_phases` carry no `legal_entity_id` column on purpose — their tenant is the project, so every read and write resolves the project first and rejects a project outside the actor's legal entity. Date ordering is enforced twice, in the service and by database constraints (`project_participants_date_order`, `project_phases_actual_date_order`), so a PATCH cannot store a reversed period. Participant expiry separates reads from writes: a participant whose period has passed is reported as `ended` at read time and excluded from the dashboard counters (`ends_on IS NULL OR ends_on >= today`), while `expireParticipants` closes the row — `status='ended'`, `version` bumped so a stale PATCH gets 409, and one `project_participant.expired` audit row per project under the `system:expiry` actor. The sweep runs on participant writes (scoped to that project), once at startup, and every six hours; it never runs on a read. Reactivating a participant whose end date has passed is rejected (400); renewal is a new row. The day is the Africa/Cairo calendar day in the sweep, the counters, and the derived read status alike. Phase status follows a fixed transition table (planned→active/cancelled, active→blocked/completed/cancelled, blocked→active/cancelled, completed and cancelled terminal) with 409 `invalid_status_transition` otherwise. Both policies are recorded as independent decisions in `docs/greenfield-foundation/08-risks-and-owner-decisions.md` (§5.1 = D-13, §5.2 = D-14).

Sweep and date hardening: the startup and timer sweeps now attach a `.catch` that logs a warning, so a failing sweep can never become an unhandled rejection that takes the process down. When the sweep owns its transaction (startup, timer) it runs inside one, so a failure cannot leave rows closed without their audit event; when it is called from a write it joins that write's transaction. The audit is a single `INSERT … SELECT` over the closed batch joined to `projects`, instead of one lookup per project. The API connection now registers a `date` type parser (OID 1082) that returns the raw `YYYY-MM-DD` text: node-postgres used to build a JS Date at local midnight, which serialized to UTC a day earlier in Egypt, so every `date` column in every module read one day back. `projects` inserts also cast their date parameters explicitly.

## Document access, temporary links, and upload policy (P1-06.3 + P1-06.4)

`document_policies` holds one policy per legal entity: a size ceiling, an allow-list of mime types, and an optional retention window. The policy is enforced inside `createVersion` before any row is written, so an oversized file or a disallowed type is refused with 400 before storage. Wildcards are rejected in the allow-list. With no policy the upload is still capped by a default ceiling of 25 MiB, and the retention date stays null.

`retention_until` on `documents` is written in the same transaction as the new version, derived from the policy window in the Africa/Cairo day, and that write bumps the document version and emits `document.retention_set` so the change is visible and audited. Link redemption returns the date so a caller knows when the document may be purged.

`document_shares` grants one permission (`view`, `download`, `edit`) to an actor or a party, optionally with an expiry. Only one active row exists per document, grantee, and permission; revoking sets `status='revoked'` and keeps the row for audit. A share past its expiry is reported as `expired` in the list, and a sweep (`expireShares`) flips expired rows so the unique index releases the slot. An actor grantee must hold an active profile in the legal entity, and a party grantee must belong to it.

`document_access_links` issues temporary links: the caller receives a random token once and only its SHA-256 is stored. Expiry is mandatory, at most 30 days out, with an optional `max_uses`. Redemption is atomic: one `UPDATE ... WHERE status='active' AND expires_at > now() AND (max_uses IS NULL OR uses < max_uses)` counts the use, so parallel redemptions cannot exceed the limit; a missing token is 404, a revoked, expired, or exhausted link is 403, and an archived or missing document is 404. Redemption is identity-only rather than permission-gated, because the recipient holds a token and not a role, and the actor must hold an active profile in the link's legal entity; an entity with no profiles at all still refuses, so the check fails closed.

Every policy change, share, link, revocation, and redemption is written to `audit_events`. Not in this slice: the file bytes and storage backend, download authorization in the storage layer, and the retention purge job.

## Workflow definitions and approval transitions (P1-07.1 + P1-07.2)

`workflow_definitions` holds a configurable approval route per legal entity and document type, and `workflow_steps` holds its ordered steps. Each step names an assignee (a role code or one actor), an optional substitute, an optional amount band (`min_amount`/`max_amount`) and an optional escalation (`escalation_after_hours` plus an escalation actor). Step sequences are unique and contiguous from 1, because a gap would let an approval skip a step; a step whose minimum exceeds its maximum is refused at creation and by a database check. The route always starts at its lowest sequence and the next step is the smallest sequence above the current one, so a route cannot close early.

`workflow_instances` is one run of a route against a document, carrying the amount and currency it was started with, the current step sequence, and a status of `running`, `approved`, `rejected`, or `returned`. `workflow_actions` records every transition with the actor, the actor they were acting for when a substitute stepped in, the reason, and the time, so the history is a replay of the route rather than a mutable status field.

Transitions: `approve` advances to the next sequence and closes the instance as `approved` when the last step is done; `reject` closes it as `rejected`; `return` sends it back to step one as `returned`. `reject` and `return` require a written reason. The current step decides who may act: an actor-assigned step accepts the assignee or their substitute, a role-assigned step accepts any active holder of that role in the entity or the substitute, and anyone else gets 403. The requester can never approve their own request, and an instance that already left `running` refuses further decisions with 409. Amount bands are checked on the current step, so a route can send large amounts to a more senior step; a step that declares a band refuses a request that carries no amount. A decision updates the instance only when its version matches, and a lost race returns 409 rather than silently overwriting. Starting an approval requires `finance.request` and deciding requires `finance.approve`, so task permissions alone cannot move money, and creating a route definition requires `roles.manage` because a route decides who may approve and up to which amount. A linked document must belong to the same legal entity and carry the route's document type.

`returned` is terminal for that instance: the requester submits a new instance after fixing the request, which keeps the audit trail of each attempt separate. Escalation is modelled but not scheduled in this slice: the columns are recorded and no timer reassigns a step yet. Notifications, tasks, and the Kanban board are the next slice (P1-07.3/07.4).

## API error contract, pagination, and confirmed sensitive operations (P1-08.2 + P1-08B.4)

Every endpoint now answers with one error shape: `{ code, message, details?, path, at }`. `code` is a stable string a client can branch on (`bad_request`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `confirmation_required`, `rate_limited`, `internal_error`), and a controller that throws `{ code, message }` keeps its own code. `message` collapses validation arrays into one line, and in a production-like environment an unexpected error is reported as a generic message while the driver text stays in the log. The `path` field carries the route without its query string, so tokens in a query are never echoed back. The filter is registered once in `AppModule`, so new controllers inherit it.

Pagination rules live in `pageParams`/`pageMeta`: `limit` defaults to 50 and is capped at 200, `offset` defaults to 0 and never goes negative, and `pageMeta` reports `total`, `limit`, `offset`, and `hasMore`. Endpoints adopt the helpers as they are touched, so the rules cannot drift per endpoint.

Sensitive operations require an explicit confirmation (`P1-08B.4`): the route is marked with `@RequireConfirmation(action)`, and the caller must send `x-confirm-action` equal to that action, `x-confirm-target` equal to the object the route acts on (the `:id` parameter, or the body `id` when the route has none), and an `x-idempotency-key` of at least 8 characters. A missing or mismatched header is refused with 428 before the handler runs, and the confirmation is recorded per actor, action, target, and key, so replaying the same key returns 409 instead of executing the operation twice; a key is a single attempt, and rows older than a day are swept on the next confirmation. `POST /projects/{id}/archive` is the first route on this gate; the remaining archive, delete, approve, and release routes move onto it as they are touched.

Not in this slice: generated OpenAPI documentation review, cursor pagination, and filtering operators beyond the existing search parameters.
