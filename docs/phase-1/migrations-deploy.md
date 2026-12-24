# Migrations deploy fix

Cause: `migrate.ts` read SQL from
`join(process.cwd(), '../../database/migrations')`, which does not exist
when the start command runs from `apps/api` on Render, and `tsc` never
copies `.sql` files into `dist`. Migrations 0030/0031 therefore never
applied in production until applied by hand.

Fix: `migrate.ts` looks for the migrations directory next to itself
first (`join(__dirname, 'migrations')`, correct in `dist`), then falls
back to `src/database/migrations` under the working directory (correct
in development). If none exists it throws and exits non-zero. The API
build now runs `scripts/copy-migrations.js` (plain Node `fs`, no new
dependency) after `tsc`, copying every `.sql` file (including
`.down.sql`) to `dist/src/database/migrations/`. Each applied
migration is printed by name, followed by the skipped count and a
final `migrations up to date` line.

Verification: `npm run build --workspace @mou/api` then check
`apps/api/dist/src/database/migrations/*.sql` exists;
`apps/api/test/migrations-deploy.spec.ts` asserts the source files
exist and, when `dist` is present, that every SQL file was copied.
