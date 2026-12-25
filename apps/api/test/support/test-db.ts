import { readFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { newDb } from 'pg-mem';
import { Pool as PgPool } from 'pg';
import type { DatabaseService, Queryable } from '../../src/database/database.service';

/** Every migration the test suites apply, in order. */
export const MIGRATIONS = [
  '0001_projects_sites_offline.sql',
  '0002_review_hardening.sql',
  '0003_organization_and_idempotency_scope.sql',
  '0004_parties_contacts.sql',
  '0005_reference_data.sql',
  '0006_catalog_master_data.sql',
  '0007_documents_metadata.sql',
  '0008_workflow_tasks.sql',
  '0009_notification_types.sql',
  '0010_employees.sql',
  '0011_roles_permissions.sql',
  '0012_user_profiles.sql',
  '0013_cost_centers.sql',
  '0014_numbering_rules.sql',
  '0015_identity_login.sql',
  '0016_identity_hardening.sql',
  '0017_authority_scopes_limits.sql',
  '0018_authority_usage_locks.sql',
  '0019_project_team_and_phases.sql',
  '0020_project_plan_integrity.sql',
  '0021_document_access_and_policy.sql',
  '0022_workflow_definitions.sql',
  '0023_operation_confirmations.sql',
  '0025_purchase_requests.sql',
  '0026_purchase_orders.sql',
];

const migrationsDir = join(__dirname, '../../../../database/migrations');

/**
 * One database per test setup: an isolated schema on the PostgreSQL service that CI provides,
 * or pg-mem when no TEST_DATABASE_URL is set. Shared by the service-level and the HTTP suites so
 * both run the same schema and the same pg-mem translation.
 */
export async function createTestPool(): Promise<InstanceType<typeof PgPool>> {
  const realDatabaseUrl = process.env.TEST_DATABASE_URL;
  let pool: InstanceType<typeof PgPool>;
  if (realDatabaseUrl) {
    const schema = `test_${randomUUID().replaceAll('-', '_')}`;
    const admin = new PgPool({ connectionString: realDatabaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new PgPool({ connectionString: realDatabaseUrl, options: `-c search_path=${schema}` });
    for (const migration of MIGRATIONS) {
      try { await pool.query(readFileSync(join(migrationsDir, migration), 'utf8')); }
      catch (e) { throw new Error(`migration ${migration} failed: ${(e as Error).message}`); }
    }
    for (const migration of ['0033_numbering_period.sql', '0034_numbering_defaults.sql', '0035_workflow_instance_cancelled.sql', '0030_purchase_order_lines.sql', '0032_purchase_order_receipts.sql', '0036_receipts_allow_multiple.sql']) {
      await pool.query(readFileSync(join(__dirname, '../../src/database/migrations', migration), 'utf8'));
    }
  } else {
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    pool = new Pool() as unknown as InstanceType<typeof PgPool>;
    for (const migration of MIGRATIONS) {
      const sql = readFileSync(join(migrationsDir, migration), 'utf8');
      // pg-mem cannot parse PL/pgSQL triggers, lacks char_length/btrim, and cannot replace a named
      // CHECK constraint in place; real PostgreSQL runs the complete migration. Trigger definitions
      // and the permission-key constraint are asserted separately.
      await pool.query(sql.split('CREATE OR REPLACE FUNCTION set_updated_at')[0].replace(/DO \$\$[\s\S]*?END \$\$;/g, '').replace(/DROP TRIGGER[\s\S]*?;/g, '').replace(/CREATE TRIGGER[\s\S]*?;/g, '').replace(/CREATE UNIQUE INDEX IF NOT EXISTS party_contacts_one_primary_idx[\s\S]*?;/g, '').replace(/ALTER TABLE audit_events ALTER COLUMN entity_id TYPE text USING entity_id::text;/g, 'ALTER TABLE audit_events ALTER COLUMN entity_id TYPE text;').replace(/ CHECK \(sha256 ~ '\^\[0-9a-f\]\{64\}\$'\)/g, '').replace(/ AND char_length\(currency\) = 3/g, '').replace(/ CHECK \(char_length\(btrim\(reason\)\) >= 10\)/g, '').replace(/ALTER TABLE role_permissions ADD CONSTRAINT role_permissions_permission_key_check CHECK \(permission_key IN \([\s\S]*?\)\);/g, '').replace(/ CHECK \(permission_key IN \([\s\S]*?\)\)/g, '').replace(/ FOR UPDATE/g, ''));
    }
    for (const migration of ['0033_numbering_period.sql', '0034_numbering_defaults.sql', '0035_workflow_instance_cancelled.sql', '0030_purchase_order_lines.sql', '0032_purchase_order_receipts.sql', '0036_receipts_allow_multiple.sql']) {
      await pool.query(readFileSync(join(__dirname, '../../src/database/migrations', migration), 'utf8'));
    }
  }
  return pool;
}

/** Wrap a pool in the shape DatabaseService exposes, with the pg-mem query translation. */
export function wrapPool(pool: InstanceType<typeof PgPool>): DatabaseService {
  const translate = (text: string, params: unknown[]) => process.env.TEST_DATABASE_URL ? { text, params } : {
    // pg-mem cannot parse ILIKE ... ESCAPE; real PostgreSQL receives the original query.
    text: text.replace(/ ESCAPE '!'/g, ''),
    params: params.map((param) => typeof param === 'string' ? param.replace(/!!/g, '\u0000').replace(/!%/g, '\\%').replace(/!_/g, '\\_').replace(/\u0000/g, '!') : param),
  };
  return {
    configured: true,
    query: async (text: string, params: unknown[] = []) => {
      const translated = translate(text, params);
      const r = await pool.query(translated.text, translated.params as never[]);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 } as never;
    },
    transaction: async <T>(work: (client: Queryable) => Promise<T>) => {
      const client = await pool.connect();
      const queryable: Queryable = {
        query: async (text: string, params: unknown[] = []) => {
          const translated = translate(text, params);
          const r = await client.query(translated.text, translated.params as never[]);
          return { rows: r.rows, rowCount: r.rowCount ?? 0 } as never;
        },
      };
      try {
        await client.query('BEGIN');
        const result = await work(queryable);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  } as unknown as DatabaseService;
}
