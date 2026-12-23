# Phase 1 report

**Status (22 December 2026): Phase 1 is delivered on `develop` (through PR #34), not on `main`, and is awaiting Mo's approval before the phase is closed.**

## What Phase 1 delivered

A modular-monolith API (NestJS + PostgreSQL) covering: projects and sites with offline sync and conflict resolution; organization, parties, reference data, catalog, cost centers and numbering; employees and user profiles; local identity with sessions, mandatory TOTP for administrative roles, and hashed, revocable tokens; role-based permissions with entity, branch, department, project, site and cost-center scopes plus time-boxed delegation and financial limits with separation of duties; document metadata, versions with SHA-256, shares, temporary links, upload policy and retention; and configurable approval routes with recorded transitions.

The web app is not at that level yet. It is one React/TypeScript screen over projects, sites, tasks, notifications and the offline queue. Shares, temporary links, upload policy, retention and the approval screens exist in the API only; the web app has no screen for them, and saying otherwise would misdescribe what a user can actually do.

Almost every change in the phase reached `develop` through a pull request that ran typecheck, the API and web test suites, and a build against a real PostgreSQL service. There is one recorded exception: the `EXCHANGE_RATE_MAX` configuration change landed directly on `develop` outside the pull request that documented it, which is why the rule "every change goes through a pull request" was written down afterwards in `docs/phase-1/README.md`. Nothing was merged to `main`, no environment or paid resource was created, and no deployment was performed.

## Delivered versus the expected first slice

What is actually working on the API side, per the merged pull requests and this report: the modular-monolith API described above — projects and sites with offline sync and conflict resolution; organization, parties, reference data, catalog, cost centers and numbering; employees and user profiles; local identity with sessions and mandatory TOTP for administrative roles; role-based permissions with scopes, delegation and financial limits; document metadata and versions; and configurable approval routes. Each slice reached `develop` through its pull request (PRs #2–#34, with #14, #21 and #27 closed unmerged and superseded).

What is still missing on the web and running side, so the delivered result is not yet a usable first slice for a real user:

- The web app is a single screen over projects, sites, tasks, notifications and the offline queue, with no sign-in: it calls the API with a development `x-actor-id` header and has no login screen, token storage or session handling (see open item 7 below).
- Document files are not stored: versions carry metadata and a storage key only, with no storage backend or download authorization yet (open item 2).
- There is no running environment: no host, managed PostgreSQL or deployment has been created, and nothing has been merged to `main` (open item 1).

## How the phase was verified

- **Automated:** the API suite exercises each slice against PostgreSQL in CI. Two acceptance tests carry the vertical flow: one at service level, and one over HTTP through routing, the validation pipe, the permission and confirmation guards and the error filter, covering a successful archive plus the refused paths (403, 428, 409, 400). The web suite covers the shell, the offline queue, and the headers the archive request must send.
- **Review:** each pull request was reviewed before merge. Review findings were fixed in the same branch, except one that was carried without a named follow-up: the auth-table cleanup interval ran as an unhandled promise rejection. It is fixed now — the sweep logs its failure instead of failing silently — and it is recorded here rather than dropped.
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
7. **The web app has no sign-in.** It calls the API with a development `x-actor-id: local-manager` header, which a production-like environment refuses, and it has no login screen, token storage or session handling. A login screen for the web is its own slice; until then the web app only works against a development API.
8. **The web app covers one screen.** Shares, temporary links, upload policy, retention and approval routes are API-only, as noted above.

## What Phase 2 should start with

Storage and document bytes with download authorization, then notifications and the task board on top of the existing approval engine, then the procurement and payment modules that consume the authority engine. Each of those needs the owner's decision on hosting before it can be called deliverable.
