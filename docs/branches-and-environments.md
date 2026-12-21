# Branches and Environments

## Repository

- Repository: `mhdslh95/mou-engineering-erp`
- Visibility: private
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

Owner-approved protections to activate in GitHub after merging PR #1 and before any code, on `main` and `develop`: block force pushes, branch deletion, and direct merges by requiring pull requests. Additional recommended protections:

- Require pull requests and review for `main` and `staging`.
- Require status checks once CI exists.
- Block force pushes and branch deletion for protected branches.
- Require conversation resolution and up-to-date branches for release merges.
- Restrict who can approve/merge releases and who can access environment secrets.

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
