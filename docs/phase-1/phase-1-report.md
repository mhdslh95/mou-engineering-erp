# Phase 1 report

## What Phase 1 delivered

A modular-monolith API (NestJS + PostgreSQL) and a React/TypeScript web app covering: projects and sites with offline sync and conflict resolution; organization, parties, reference data, catalog, cost centers and numbering; employees and user profiles; local identity with sessions, mandatory TOTP for administrative roles, and hashed, revocable tokens; role-based permissions with entity, branch, department, project, site and cost-center scopes plus time-boxed delegation and financial limits with separation of duties; document metadata, versions with SHA-256, shares, temporary links, upload policy and retention; and configurable approval routes with recorded transitions.

Every change in the phase reached `develop` through a pull request that ran typecheck, the API and web test suites, and a build against a real PostgreSQL service. Nothing was merged to `main`, no environment or paid resource was created, and no deployment was performed.

## How the phase was verified

- **Automated:** the API suite exercises each slice against PostgreSQL in CI, including the acceptance flow that runs one project end to end and the audit trail it leaves. The web suite covers the shell and the offline queue.
- **Review:** each pull request was reviewed before merge; review findings were either fixed in the same branch or carried into a named follow-up, never dropped silently.
- **Documentation:** each slice records its rules and its deliberate exclusions in `docs/phase-1/README.md`, decisions that need the owner are recorded in `docs/greenfield-foundation/08-risks-and-owner-decisions.md`, and `docs/phase-1/acceptance-matrix.md` maps every backlog item to its evidence.

## Decisions taken during the phase

- Financial authority is a first-class engine, not a field on a role: limits belong to a role or a person, usage accumulates on the requester, approvals freeze an authority snapshot, and the database itself refuses self-approval.
- Permission rules live in one SQL fragment shared by the guard and the engine, so a rule cannot exist in one and be missing in the other.
- Sensitive operations require an explicit, replay-safe confirmation instead of relying on the client being careful.
- Errors have one shape with a stable code, and unexpected errors are masked outside development.

## Open items before real use

1. **Deployment is not decided.** Running this needs a host, a managed PostgreSQL, `TOTP_ENCRYPTION_KEY` set to a real key, `TRUST_PROXY` behind a trusted proxy, and a schedule for the cleanup jobs. None of that is created yet.
2. **File bytes are not stored.** Document versions carry metadata and a storage key; a storage backend and download authorization are Phase 2 work.
3. **Notifications, tasks board, and escalation timers** are modelled but not delivered: the workflow engine records escalation fields without scheduling them.
4. **Owner decisions still open** include the final authority matrix (D-08), the hosting choice, and the retention periods per document type.
5. **Accessibility** is a review checklist so far; the screens have not been audited one by one against it.
6. **Synthetic data** exists for acceptance and demos, but no production data migration or import tooling has been written.

## What Phase 2 should start with

Storage and document bytes with download authorization, then notifications and the task board on top of the existing approval engine, then the procurement and payment modules that consume the authority engine. Each of those needs the owner's decision on hosting before it can be called deliverable.
