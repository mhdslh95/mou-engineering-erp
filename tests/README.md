# Tests

- API: `apps/api/test/projects-offline.spec.ts` (Jest + pg-mem).
- Web: `apps/web/src/App.spec.tsx` and `apps/web/src/lib/offline-queue.spec.ts` (Vitest).
- Run all: `npm test`.

Set `TEST_DATABASE_URL` to a disposable PostgreSQL database to run API tests against real PostgreSQL transactions/triggers; CI does this with a PostgreSQL service.
