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
