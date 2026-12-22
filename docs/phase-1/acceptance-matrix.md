# Phase 1 acceptance matrix

Every row names the artefact that proves the outcome, so a reviewer can check the claim instead of trusting it. Test names refer to `apps/api/test/projects-offline.spec.ts` unless stated otherwise.

| Backlog | Outcome | Evidence |
| --- | --- | --- |
| P1-01 | Foundation, offline sync, idempotency, conflict handling | `creates, reads, updates with version, and creates a site`; `is idempotent for repeated offline operations`; `records and resolves version conflicts without silent overwrite` |
| P1-02 | Projects, sites, organization, parties, reference data, catalog | `documents duplicate-conflict preflight and composite idempotency in migrations` plus the module suites for parties, reference, catalog and cost centers |
| P1-03 | Roles, permissions, assignment scopes, financial limits, delegation, separation of duties | `enforces PermissionGuard from user profile assignments, not role headers`; authority suite (`delegation`, `financial limit`, `separation of duties`); `docs/greenfield-foundation/08-risks-and-owner-decisions.md` §5 |
| P1-04 | Employees, user profiles, identity login, TOTP, session scope | identity suite (`login`, `totp`, `session scope`); `docs/phase-1/README.md` identity sections |
| P1-05 | Project team, lifecycle phases, dashboard | `adds participants with party roles…`; `runs phases in parallel groups and reports a dashboard…`; `reports expired participants as ended on read…` |
| P1-06 | Document metadata, versions and SHA-256, shares, temporary links, upload policy | `enforces the entity upload policy on new versions and derives a retention date`; `shares a document, rejects a duplicate share…`; `docs/phase-1/README.md` document access section |
| P1-07 | Workflow definitions, approval transitions, tasks | `runs a two-step route, refuses self approval…`; `returns a request to the first step with the reason recorded` |
| P1-08 | Audit events, error contract, pagination, confirmed sensitive operations | `refuses an unconfirmed sensitive action…`; `masks unexpected errors and keeps a stable code…`; `caps pagination and reports whether rows exist`; audit assertions in the acceptance flow |
| P1-09 | Acceptance, synthetic data, documentation | `Phase 1 acceptance: one vertical flow end to end`; `seeds a deterministic synthetic dataset idempotently`; this matrix, the phase report, and the accessibility checklist |

## Cross-cutting evidence

- **End to end:** the acceptance flow takes one project from creation through participant, phase, document version, share, approval route, and an approved decision, then asserts the audit trail contains each action.
- **Security:** the guard derives permissions from active role assignments and delegations only, production-like environments reject the development actor header, unexpected errors are masked, and sensitive operations need an explicit confirmation key that cannot be replayed.
- **Data integrity:** unique indexes cover active assignments, shares, limits, and confirmations; version columns guard concurrent edits; date-order and amount-band checks live in the database as well as the service.
- **Known gaps** are listed at the end of `docs/phase-1/phase-1-report.md` rather than implied by silence.
