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

## Branch protection — verified state (22 December 2026)

Verified through the GitHub connector (`list_branches`) on 22 December 2026:

| Branch | Head at verification | `protected` |
|---|---|---|
| `main` | `8951f5ed092a94345a6db40544441fb2ad1cce4b` (Initial commit) | `true` |
| `develop` | `cb269135210110bcb2915610eeb197cdf5f61035` (merge of PR #34) | `true` |
| `staging` | `8951f5ed092a94345a6db40544441fb2ad1cce4b` (Initial commit) | not verified in this pass |

Honest limit of this verification: the GitHub connector exposes no branch-protection or ruleset read/write tool, so the individual D-11 settings — block force pushes, block branch deletion, require a pull request (no direct push/merge), required reviews, and required status checks — could **not** be read individually, and none was changed in this pass. `protected: true` on `main` and `develop` is the only setting value actually observed; it must not be read as proof of each individual rule, in particular not as proof that direct pushes are refused for every actor (administrator bypass settings are among the unreadable fields).

Consequence for the recorded `EXCHANGE_RATE_MAX` exception (a configuration change that landed directly on `develop` outside its pull request, see `docs/phase-1/phase-1-report.md`): this alignment cannot confirm from readable settings that such a direct push is now technically impossible. The standing rule remains procedural — every change goes through a pull request — until the owner reads the detailed protection settings in GitHub settings (or grants a tool that can) and the individual values are recorded here.

Open item (proposal, not enabled): required status checks. CI exists and runs on pull requests to `develop`; requiring its check before merge is proposed for the owner's decision and was deliberately not enabled in this pass.

Recommended protections still to confirm individually: require pull requests and review for `main` and `staging`; block force pushes and branch deletion; require conversation resolution and up-to-date branches for release merges; restrict who can approve/merge releases and who can access environment secrets.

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
