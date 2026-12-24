import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';

function migrationsDir(): string {
  const candidates = [
    join(__dirname, 'migrations'),
    join(process.cwd(), 'src/database/migrations'),
    join(process.cwd(), 'apps/api/src/database/migrations'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`Migrations directory not found; looked in: ${candidates.join(', ')}`);
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const dir = migrationsDir();
  let applied = 0;
  let skipped = 0;
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()) {
    const exists = await pool.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
    if (exists.rowCount) { skipped += 1; continue; }
    await pool.query(readFileSync(join(dir, file), 'utf8'));
    await pool.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
    applied += 1;
    console.log(`Applied ${file}`);
  }
  console.log(`Skipped ${skipped} already-applied migration(s)`);
  console.log('migrations up to date');
  await pool.end();
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
