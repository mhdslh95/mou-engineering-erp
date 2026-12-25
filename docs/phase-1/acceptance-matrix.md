# Phase 1 acceptance matrix

Every row names the artefact that proves the outcome, so a reviewer can check the claim instead of trusting it. Test names refer to `apps/api/test/projects-offline.spec.ts` unless stated otherwise.

| Backlog | Outcome | Evidence |
| --- | --- | --- |
| P1-01 | Foundation, offline sync, idempotency, conflict handling | `creates, reads, updates with version, and creates a site`; `is idempotent for repeated offline operations`; `records and resolves version conflicts without silent overwrite` |
| P1-02 | Projects, sites, organization, parties, reference data, catalog | `runs organization master data vertically with scope, version, archive, and audit`; `runs parties and contacts vertically with roles, scope, primary contact, and audit`; `updates/archives reference data with global audit and validates dates`; `runs catalog master data vertically`; `runs cost centers…` (in `blocks archiving a role with active assignments and runs cost centers`); `runs numbering rules with atomic generation and scope uniqueness`; `documents duplicate-conflict preflight and composite idempotency in migrations` |
| P1-03 | Roles, permissions, assignment scopes, financial limits, delegation, separation of duties | `enforces PermissionGuard from user profile assignments, not role headers`; authority suite (`delegation`, `financial limit`, `separation of duties`); `docs/greenfield-foundation/08-risks-and-owner-decisions.md` §5 |
| P1-04 | Employees, user profiles, identity login, TOTP, session scope | `runs identity login with sessions, revoke, password change, and TOTP`; `denies full session to admin without TOTP and enforces Bearer scope in PermissionGuard`; `validates employee department branch, shared search escaping, audit total, and user profiles`; `runs roles, permissions, scoped assignments, and actor checks vertically`; `docs/phase-1/README.md` identity sections |
| P1-05 | Project team, lifecycle phases, dashboard | `adds participants with party roles…`; `runs phases in parallel groups and reports a dashboard…`; `reports expired participants as ended on read…` |
| P1-06 | Document metadata, versions and SHA-256, shares, temporary links, upload policy | `enforces the entity upload policy on new versions and derives a retention date`; `shares a document, rejects a duplicate share…`; `docs/phase-1/README.md` document access section |
| P1-07 | Workflow definitions, approval transitions, tasks | `runs a two-step route, refuses self approval…`; `returns a request to the first step with the reason recorded` |
| P1-08 | Audit events, error contract, pagination, confirmed sensitive operations | `refuses an unconfirmed sensitive action…`; `masks unexpected errors and keeps a stable code…`; `caps pagination and reports whether rows exist`; audit assertions in the acceptance flow |
| P1-09 | Acceptance, synthetic data, documentation | `takes a project from creation to an approved contract with audit evidence` (service level); `takes a project from creation to a confirmed archive over HTTP and refuses every bad path` (`apps/api/test/http-acceptance.spec.ts`); `seeds a deterministic synthetic dataset idempotently`; this matrix, the phase report, and the accessibility checklist |

## Cross-cutting evidence

- **End to end:** the acceptance flow takes one project from creation through participant, phase, document version, share, approval route, and an approved decision, then asserts the audit trail contains each action. The HTTP acceptance test covers a narrower path on purpose: it creates a project and archives it through the real routing stack — global prefix, validation pipe, permission guard, confirmation guard, error filter — and asserts the refused paths (403, 428, 409, 400) alongside the successful one, not the full vertical flow.
- **Security:** the guard derives permissions from active role assignments and delegations only, production-like environments reject the development actor header, unexpected errors are masked, and sensitive operations need an explicit confirmation key that cannot be replayed.
- **Data integrity:** unique indexes cover active assignments, shares, limits, and confirmations; version columns guard concurrent edits; date-order and amount-band checks live in the database as well as the service.
- **Known gaps** are listed at the end of `docs/phase-1/phase-1-report.md` rather than implied by silence.

## Procurement (post-Phase-1 slices)

| Slice | Outcome | Evidence |
| --- | --- | --- |
| #65 | Cancel approved request when no active order | web/API tests in PR |
| #72 | Withdraw submitted request with reason | API tests in PR |
| #73 | Workflow instance `cancelled` status (migration 0035) | migration test |
| #74 | Withdraw on real Postgres | `purchase-request-withdraw.db.spec.ts` |
| #75 | Lazy escalation sweep before inbox reads | unit tests |
| #76 | Three-way match, tolerance 0 | supplier-invoice unit tests |
| #77 | Partial receipts + migration 0036 | `partial-receipts.db.spec.ts` |
| #78 | Partial receipt UI + received value | `App.spec.tsx` partial receipt UI |
| #80 | Order cancel guard | `purchase-order-cancel-guard.spec.ts` |
| #81 | Statement received value/total | `supplier-statement-received.spec.ts` |
| #82 | Line received/remaining quantities | `order-line-received.spec.ts`, `App.spec.tsx` |
| #83 | Receipt form reset | `App.spec.tsx` |
