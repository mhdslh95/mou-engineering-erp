import { Pool } from 'pg';
import { seedReference } from './seed-reference';
// Default seed is reference-only and safe for real environments. Demo data is
// available only through db:seed:demo with ALLOW_DEMO_SEED=true.
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try { await seedReference(pool); console.log('Reference seed ready'); }
  finally { await pool.end(); }
}
void main();
