# Branches and Environments

## Repository

- Repository: `mhdslh95/mou-engineering-erp`
- Visibility: public (verified 22 December 2026; converting it to private is a pending owner decision — not changed by this alignment)
- Principal/default branch: `main`
- Independence: no code, deployment, database, storage, or secret sharing with any other project.

## Branches

| Branch | Purpose | Deployment rule |
|---|---|---|
| `main` | Principal branch; reviewed, release-ready source | No automatic Production deployment in Phase 0; later releases require explicit approval |
| `develop` | Integration of approved phase/feature work | May deploy to Development only after that environment is approved/provisioned |
| `staging` | Release candidate validation | May deploy to Staging only after approval/provisioning and data-safety review |
| `phase/<n>-<topic>` or `feature/<topic>` | Short-lived implementation branches | No direct environment deployment except preview environments if later approved |
| `hotfix/<topic>` | Urgent correction from `main` | Production release still requires explicit approval |

## Branch protection — verified state (23 December 2026)

The values below were verified from the repository settings on 23 December 2026 and are recorded here as observed fact. No setting was changed by this documentation update.

### Ruleset "Protect main"

- Status: Active
- Target: `refs/heads/main`
- Bypass list: empty
- Restrict deletions: enabled
- Block force pushes: enabled
- Require a pull request before merging: enabled
- Require status checks to pass: not enabled
- Not enabled: restrict creations, restrict updates, require linear history, require signed commits, require deployments to succeed, require code scanning results, require code quality results

### Ruleset "Protect develop"

- Status: Active
- Target: `refs/heads/develop`
- Bypass list: empty
- Restrict deletions: enabled
- Block force pushes: enabled
- Require a pull request before merging: enabled
- Require status checks to pass: enabled
- Not enabled, including: dismiss stale pull request approvals when new commits are pushed, require conversation resolution before merging, require signed commits, require code scanning results

### D-11 status

D-11 is actually in force on both branches in its three core items: branch deletion is restricted, force pushes are blocked, and direct pushes are prevented by requiring a pull request before merging. Required status checks are mandatory on `develop` only; they are not enabled on `main`.

### Open items requiring Mo's decision (recorded, not enabled)

1. Required status checks on `main`.
2. The number of required pull request approvals. There is currently no minimum number of approvals, so a pull request can be merged by its author without review.
3. The policy for dismissing stale approvals and for requiring conversation resolution before merging.

## Environments

| Environment | Data | Purpose | Phase 0 state |
|---|---|---|---|
| Development | Synthetic/sanitized only | Daily development and automated tests | Designed only; not provisioned |
| Staging | Synthetic or controlled rehearsal data | UAT, release rehearsal, performance/security tests | Designed only; not provisioned |
| Production | Live company data | Approved releases only | Designed only; not provisioned, no deployment |

Each environment must have separate:

- Database and backup policy.
- Object-storage bucket/container.
- Secrets and service accounts.
- Domain/URL and TLS certificate.
- Email/notification sender configuration.
- AI provider keys, budgets, and data-egress controls.
- Monitoring, logs, alerts, and audit retention.

## Release gates for later phases

1. Approved phase scope and acceptance criteria.
2. Passing unit, integration, E2E, security, performance, and offline/sync tests relevant to the phase.
3. Database change rehearsal and rollback evidence.
4. Backup taken and restore path verified.
5. Staging UAT sign-off.
6. Explicit Production approval from the project owner.
7. Release notes, monitoring window, and rollback owner.
