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

API tests run the real migration and repository/service logic against `pg-mem` (in-memory PostgreSQL-compatible test database), covering project/site persistence, version updates, idempotent offline replay, conflict recording/resolution, and viewer write denial. Web tests cover Arabic UI rendering and the offline queue.

## Boundaries and next Phase 1 work

- D-08, D-09, and D-12 remain phase decisions, not assumptions.
- Next: real identity/sessions/permissions, organization/master-data expansion, documents, workflow, and broader acceptance tests.
- No production deployment or provider selection is included.
