import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const dir = join(process.cwd(), '../../database/migrations');
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()) {
    const exists = await pool.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
    if (exists.rowCount) continue;
    await pool.query(readFileSync(join(dir, file), 'utf8'));
    await pool.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
    console.log(`Applied ${file}`);
  }
  await pool.end();
}
void main();
