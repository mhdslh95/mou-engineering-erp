import { HttpException } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { newDb } from 'pg-mem';
import { Pool as PgPool } from 'pg';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../src/database/database.service';
import { ProjectsRepository } from '../src/projects/projects.repository';
import { ProjectsService } from '../src/projects/projects.service';
import { OfflineService } from '../src/offline/offline.service';
import { OrganizationRepository } from '../src/organization/organization.repository';
import { OrganizationService } from '../src/organization/organization.service';
import { PartiesRepository } from '../src/parties/parties.repository';
import { PartiesService } from '../src/parties/parties.service';
import { legalEntityId } from '../src/common/legal-entity-id';
import { ReferenceRepository } from '../src/reference/reference.repository';
import { ReferenceService } from '../src/reference/reference.service';
import { CreateExchangeRateDto } from '../src/reference/reference.dto';
import { CatalogRepository } from '../src/catalog/catalog.repository';
import { CatalogService } from '../src/catalog/catalog.service';
import { AuthService, decryptSecret, totpCode } from '../src/auth/auth.service';
import { DocumentsRepository } from '../src/documents/documents.repository';
import { DocumentsService } from '../src/documents/documents.service';
import { WorkflowRepository } from '../src/workflow/workflow.repository';
import { AuditSearchRepository } from '../src/audit-search/audit-search.repository';
import { EmployeesRepository } from '../src/employees/employees.repository';
import { RolesRepository } from '../src/roles/roles.repository';
import { UserProfilesRepository } from '../src/user-profiles/user-profiles.repository';
import { CostCentersRepository } from '../src/cost-centers/cost-centers.repository';
import { NumberingRepository } from '../src/numbering/numbering.repository';
import { NumberingService } from '../src/numbering/numbering.service';
import { CostCentersService } from '../src/cost-centers/cost-centers.service';
import { UserProfilesService } from '../src/user-profiles/user-profiles.service';
import { RolesService } from '../src/roles/roles.service';
import { AuthorityRepository } from '../src/authority/authority.repository';
import { AuthorityService } from '../src/authority/authority.service';
import { ProjectPlanService } from '../src/projects/project-plan.service';
import { DocumentAccessService } from '../src/documents/document-access.service';
import { ApprovalWorkflowService } from '../src/workflow/approval.service';
import { ConfirmationGuard } from '../src/common/confirmation';
import { throwError } from 'rxjs';
import { ApiErrorFilter, pageParams, pageMeta } from '../src/common/api-contract';
import { seedSynthetic } from '../src/database/seed-synthetic';
import { EmployeesService } from '../src/employees/employees.service';
import { AuditSearchService } from '../src/audit-search/audit-search.service';
import { WorkflowService } from '../src/workflow/workflow.service';
import { seedDemo } from '../src/database/seed-demo';
import { ActorHeadersGuard, PermissionGuard } from '../src/common/actor';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SyncOfflineOperationsDto } from '../src/offline/offline.dto';

const actor = { id: 'manager-1', role: 'project_manager' as const };
const entityId = '11111111-1111-4111-8111-111111111111';
const otherEntityId = '12121212-1212-4121-8121-121212121212';
// Same clock the service uses: the Cairo calendar day.
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daysAgo = (days: number) => { const d = new Date(`${cairoToday()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };

const realDatabaseUrl = process.env.TEST_DATABASE_URL;
const itRealDatabase = realDatabaseUrl ? it : it.skip;

async function setup() {
  let pool: InstanceType<typeof PgPool>;
  if (realDatabaseUrl) {
    // CI provides a real PostgreSQL service. Each setup gets an isolated
    // schema so transaction, trigger, unique-race, and rollback behavior are
    // exercised by PostgreSQL itself, not an in-memory substitute.
    const schema = `test_${randomUUID().replaceAll('-', '_')}`;
    const admin = new PgPool({ connectionString: realDatabaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new PgPool({ connectionString: realDatabaseUrl, options: `-c search_path=${schema}` });
    for (const migration of ['0001_projects_sites_offline.sql', '0002_review_hardening.sql', '0003_organization_and_idempotency_scope.sql', '0004_parties_contacts.sql', '0005_reference_data.sql', '0006_catalog_master_data.sql', '0007_documents_metadata.sql', '0008_workflow_tasks.sql', '0009_notification_types.sql', '0010_employees.sql', '0011_roles_permissions.sql', '0012_user_profiles.sql', '0013_cost_centers.sql', '0014_numbering_rules.sql', '0015_identity_login.sql', '0016_identity_hardening.sql', '0017_authority_scopes_limits.sql', '0018_authority_usage_locks.sql', '0019_project_team_and_phases.sql', '0020_project_plan_integrity.sql', '0021_document_access_and_policy.sql', '0022_workflow_definitions.sql', '0023_operation_confirmations.sql']) {
      await pool.query(readFileSync(join(__dirname, '../../../database/migrations', migration), 'utf8'));
    }
  } else {
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    pool = new Pool() as unknown as InstanceType<typeof PgPool>;
    for (const migration of ['0001_projects_sites_offline.sql', '0002_review_hardening.sql', '0003_organization_and_idempotency_scope.sql', '0004_parties_contacts.sql', '0005_reference_data.sql', '0006_catalog_master_data.sql', '0007_documents_metadata.sql', '0008_workflow_tasks.sql', '0009_notification_types.sql', '0010_employees.sql', '0011_roles_permissions.sql', '0012_user_profiles.sql', '0013_cost_centers.sql', '0014_numbering_rules.sql', '0015_identity_login.sql', '0016_identity_hardening.sql', '0017_authority_scopes_limits.sql', '0018_authority_usage_locks.sql', '0019_project_team_and_phases.sql', '0020_project_plan_integrity.sql', '0021_document_access_and_policy.sql', '0022_workflow_definitions.sql', '0023_operation_confirmations.sql']) {
      const sql = readFileSync(join(__dirname, '../../../database/migrations', migration), 'utf8');
      // pg-mem cannot parse PL/pgSQL triggers, lacks char_length/btrim, and cannot replace a named
      // CHECK constraint in place; real PostgreSQL runs the complete migration. Trigger definitions
      // and the permission-key constraint are asserted separately.
      await pool.query(sql.split('CREATE OR REPLACE FUNCTION set_updated_at')[0].replace(/DO \$\$[\s\S]*?END \$\$;/g, '').replace(/DROP TRIGGER[\s\S]*?;/g, '').replace(/CREATE TRIGGER[\s\S]*?;/g, '').replace(/CREATE UNIQUE INDEX IF NOT EXISTS party_contacts_one_primary_idx[\s\S]*?;/g, '').replace(/ALTER TABLE audit_events ALTER COLUMN entity_id TYPE text USING entity_id::text;/g, 'ALTER TABLE audit_events ALTER COLUMN entity_id TYPE text;').replace(/ CHECK \(sha256 ~ '\^\[0-9a-f\]\{64\}\$'\)/g, '').replace(/ AND char_length\(currency\) = 3/g, '').replace(/ CHECK \(char_length\(btrim\(reason\)\) >= 10\)/g, '').replace(/ALTER TABLE role_permissions ADD CONSTRAINT role_permissions_permission_key_check CHECK \(permission_key IN \([\s\S]*?\)\);/g, '').replace(/ CHECK \(permission_key IN \([\s\S]*?\)\)/g, '').replace(/ FOR UPDATE/g, ''));
    }
  }
  await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency)
    VALUES($1,'DEMO','شركة','Demo','EG','EGP'),($2,'OTHER','أخرى','Other','EG','EGP')`, [entityId, otherEntityId]);
  const translate = (text: string, params: unknown[]) => process.env.TEST_DATABASE_URL ? { text, params } : {
    // pg-mem cannot parse ILIKE ... ESCAPE; real PostgreSQL receives the original query.
    text: text.replace(/ ESCAPE '!'/g, ''),
    params: params.map((param) => typeof param === 'string' ? param.replace(/!!/g, '\u0000').replace(/!%/g, '\\%').replace(/!_/g, '\\_').replace(/\u0000/g, '!') : param),
  };
  const db = {
    configured: true,
    query: async (text: string, params: unknown[] = []) => {
      const translated = translate(text, params);
      const r = await pool.query(translated.text, translated.params as never[]);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 };
    },
    transaction: async <T>(work: (client: Queryable) => Promise<T>) => {
      const client = await pool.connect();
      const queryable: Queryable = {
        query: async (text: string, params: unknown[] = []) => {
          const translated = translate(text, params);
          const r = await client.query(translated.text, translated.params as never[]);
          return { rows: r.rows, rowCount: r.rowCount ?? 0 };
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
  const repo = new ProjectsRepository(db);
  const projects = new ProjectsService(repo, db);
  const offline = new OfflineService(db, projects);
  const organization = new OrganizationService(new OrganizationRepository(db), db);
  const parties = new PartiesService(new PartiesRepository(db), db);
  const reference = new ReferenceService(new ReferenceRepository(db), db);
  const catalog = new CatalogService(new CatalogRepository(db), db);
  const documentAccess = new DocumentAccessService(db);
  const documents = new DocumentsService(new DocumentsRepository(db), db, documentAccess);
  const workflow = new WorkflowService(new WorkflowRepository(db), db);
  const approvals = new ApprovalWorkflowService(db);
  const auditSearch = new AuditSearchService(new AuditSearchRepository(db));
  const employees = new EmployeesService(new EmployeesRepository(db), db);
  const roles = new RolesService(new RolesRepository(db), db);
  const userProfiles = new UserProfilesService(new UserProfilesRepository(db), db);
  const costCenters = new CostCentersService(new CostCentersRepository(db), db);
  const numbering = new NumberingService(new NumberingRepository(db), db);
  const auth = new AuthService(db);
  const authority = new AuthorityService(new AuthorityRepository(db), db);
  return { db, pool, projects, offline, organization, parties, reference, catalog, documents, documentAccess, approvals, workflow, auditSearch, employees, roles, userProfiles, costCenters, numbering, auth, authority };
}

describe('Projects & Sites vertical with Offline foundation', () => {
  it('creates, reads, updates with version, and creates a site', async () => {
    const { projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-100', nameAr: 'برج سكني', nameEn: 'Residential Tower',
      legalEntityId: entityId, currency: 'EGP', status: 'active',
    }, actor);
    expect(project.version).toBe(1);
    const updated = await projects.updateProject(project.id, { legalEntityId: entityId, expectedVersion: 1, managerName: 'Ahmed' }, actor);
    expect(updated.version).toBe(2);
    expect(updated.managerName).toBe('Ahmed');
    const site = await projects.createSite({
      projectId: project.id, legalEntityId: entityId, code: 'S1', nameAr: 'الموقع أ', nameEn: 'Site A', status: 'active',
    }, actor);
    expect((await projects.listSites(project.id, entityId))[0].id).toBe(site.id);
  });

  it('is idempotent for repeated offline operations', async () => {
    const { offline, projects } = await setup();
    const operation = {
      operationId: '55555555-5555-4555-8555-555555555555',
      idempotencyKey: 'device-1:op-1', type: 'project.create' as const,
      payload: { id: '66666666-6666-4666-8666-666666666666', code: 'PRJ-OFF', nameAr: 'مشروع أوفلاين', nameEn: 'Offline Project', legalEntityId: entityId, currency: 'EGP' },
      clientCreatedAt: new Date().toISOString(),
    };
    const first = await offline.sync([operation], actor);
    const second = await offline.sync([operation], actor);
    expect(first[0].status).toBe('synced');
    expect(second[0].status).toBe('duplicate');
    expect(await projects.listProjects(entityId, 'PRJ-OFF')).toHaveLength(1);
  });

  it('records and resolves version conflicts without silent overwrite', async () => {
    const { offline, projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-C', nameAr: 'مشروع تعارض', nameEn: 'Conflict Project', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    await projects.updateProject(project.id, { legalEntityId: entityId, expectedVersion: 1, managerName: 'Server Manager' }, actor);
    const [result] = await offline.sync([{
      operationId: '77777777-7777-4777-8777-777777777777', idempotencyKey: 'device-2:op-9',
      type: 'project.update', baseVersion: 1,
      payload: { id: project.id, legalEntityId: entityId, managerName: 'Offline Manager' },
      clientCreatedAt: new Date().toISOString(),
    }], actor);
    expect(result.status).toBe('conflict');
    expect((await projects.getProject(project.id, entityId)).managerName).toBe('Server Manager');
    const conflicts = await offline.listConflicts(entityId);
    expect(conflicts).toHaveLength(1);
    await offline.resolveConflict(conflicts[0].id, entityId, 'apply_client', actor);
    expect((await projects.getProject(project.id, entityId)).managerName).toBe('Offline Manager');
  });

  it('enforces PermissionGuard from user profile assignments, not role headers', async () => {
    process.env.NODE_ENV = 'test'; const { roles, userProfiles, db } = await setup();
    const role = await roles.create({ legalEntityId: entityId, code: 'READER', nameAr: 'قارئ', nameEn: 'Reader', permissions: ['projects.read'] }, actor);
    await userProfiles.create({ legalEntityId: entityId, actorId: 'reader-1', displayNameAr: 'قارئ', displayNameEn: 'Reader' }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: role.id, actorId: 'reader-1' }, actor);
    const makeGuard = (permission: string) => new PermissionGuard(
      { getAllAndOverride: () => permission } as never, db as never);
    const ctx = { getHandler: () => null, getClass: () => null,
      switchToHttp: () => ({ getRequest: () => ({
        header: (n: string) => n === 'x-actor-id' ? 'reader-1' : 'admin',
        query: { legalEntityId: entityId }, body: {}, params: {},
      }) }) } as never;
    await expect(makeGuard('projects.read').canActivate(ctx)).resolves.toBe(true);
    await expect(makeGuard('projects.write').canActivate(ctx)).rejects.toThrow('Permission denied');
  });

  it('validates offline DTO type and batch size', async () => {
    const invalid = plainToInstance(SyncOfflineOperationsDto, { operations: [{
      operationId: '88888888-8888-4888-8888-888888888888', idempotencyKey: 'bad-type',
      type: 'project.delete', payload: { legalEntityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, clientCreatedAt: new Date().toISOString(),
    }] });
    expect((await validate(invalid)).length).toBeGreaterThan(0);
    const tooMany = plainToInstance(SyncOfflineOperationsDto, {
      operations: Array.from({ length: 101 }, (_, i) => ({
        operationId: `88888888-8888-4888-8888-${String(i).padStart(12, '0')}`,
        idempotencyKey: `op-${i}`, type: 'project.create', payload: {},
        clientCreatedAt: new Date().toISOString(),
      })),
    });
    expect((await validate(tooMany)).some(e => e.constraints?.arrayMaxSize)).toBe(true);
  });

  it('records a failed operation and continues the batch', async () => {
    const { offline, projects } = await setup();
    const results = await offline.sync([
      {
        operationId: '99999999-9999-4999-8999-999999999991', idempotencyKey: 'batch-bad',
        type: 'project.create',
        payload: { code: 'BAD', nameAr: 'سيئ', nameEn: 'Bad', legalEntityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', currency: 'EGP' },
        clientCreatedAt: new Date().toISOString(),
      },
      {
        operationId: '99999999-9999-4999-8999-999999999992', idempotencyKey: 'batch-good',
        type: 'project.create',
        payload: { code: 'GOOD', nameAr: 'جيد', nameEn: 'Good', legalEntityId: entityId, currency: 'EGP' },
        clientCreatedAt: new Date().toISOString(),
      },
    ], actor);
    expect(results.map(r => r.status)).toEqual(['failed', 'synced']);
    expect(results[0].message).toBeTruthy();
    expect(await projects.listProjects(entityId, 'GOOD')).toHaveLength(1);
    const replay = await offline.sync([{
      operationId: '99999999-9999-4999-8999-999999999991', idempotencyKey: 'batch-bad',
      type: 'project.create', payload: { legalEntityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, clientCreatedAt: new Date().toISOString(),
    }], actor);
    expect(replay[0].status).toBe('failed');
  });

  it('returns stored conflict status on replay instead of duplicate', async () => {
    const { offline, projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-REPLAY', nameAr: 'إعادة', nameEn: 'Replay', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    await projects.updateProject(project.id, { legalEntityId: entityId, expectedVersion: 1, managerName: 'Server' }, actor);
    const operation = {
      operationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', idempotencyKey: 'conflict-replay',
      type: 'project.update' as const, baseVersion: 1,
      payload: { id: project.id, legalEntityId: entityId, managerName: 'Client' },
      clientCreatedAt: new Date().toISOString(),
    };
    expect((await offline.sync([operation], actor))[0].status).toBe('conflict');
    expect((await offline.sync([operation], actor))[0].status).toBe('conflict');
  });

  it('isolates projects and sites by legal entity', async () => {
    const { projects } = await setup();
    const project = await projects.createProject({
      code: 'ISO-1', nameAr: 'عزل', nameEn: 'Isolated', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    expect(await projects.listProjects(otherEntityId)).toHaveLength(0);
    await expect(projects.getProject(project.id, otherEntityId)).rejects.toThrow('not found');
    await expect(projects.listSites(project.id, otherEntityId)).rejects.toThrow('not found');
    await expect(projects.createSite({
      projectId: project.id, legalEntityId: otherEntityId, code: 'X1', nameAr: 'موقع', nameEn: 'Site',
    }, actor)).rejects.toThrow('not found');
  });

  it('handles concurrent replay of the same idempotency key in real transactions', async () => {
    const { offline, pool } = await setup();
    const operation = {
      operationId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', idempotencyKey: 'race-key',
      type: 'project.create' as const,
      payload: { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', code: 'RACE', nameAr: 'سباق', nameEn: 'Race', legalEntityId: entityId, currency: 'EGP' },
      clientCreatedAt: new Date().toISOString(),
    };
    const results = await Promise.all([offline.sync([operation], actor), offline.sync([operation], actor)]);
    expect(results.map(r => r[0].status).sort()).toEqual(['duplicate', 'synced']);
    const count = async (sql: string, params: unknown[] = []) => Number((await pool.query(sql, params as never[])).rows[0].count);
    expect(await count("SELECT count(*)::int AS count FROM projects WHERE code='RACE'")).toBe(1);
    expect(await count("SELECT count(*)::int AS count FROM offline_operations WHERE idempotency_key='race-key'")).toBe(1);
    expect(await count("SELECT count(*)::int AS count FROM audit_events WHERE action='project.created' AND legal_entity_id=$1", [entityId])).toBe(1);
  });

  it('persists failed message and audit actor/entity in the database', async () => {
    const { offline, projects, pool } = await setup();
    const [failed] = await offline.sync([{
      operationId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', idempotencyKey: 'failed-db',
      type: 'project.create',
      payload: { code: 'FAILDB', nameAr: 'فشل', nameEn: 'Fail', legalEntityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', currency: 'EGP' },
      clientCreatedAt: new Date().toISOString(),
    }], actor);
    expect(failed.status).toBe('failed');
    const stored = await pool.query('SELECT status,message,legal_entity_id FROM offline_operations WHERE idempotency_key=$1', ['failed-db']);
    expect(stored.rows[0].status).toBe('failed');
    expect(stored.rows[0].message).toBeTruthy();
    const project = await projects.createProject({
      code: 'AUDIT-1', nameAr: 'تدقيق', nameEn: 'Audit', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    const audit = await pool.query('SELECT actor_id,actor_role,action,legal_entity_id,after_snapshot FROM audit_events WHERE entity_id=$1', [project.id]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ actor_id: actor.id, actor_role: actor.role, action: 'project.created', legal_entity_id: entityId });
  });

  itRealDatabase('rolls back entity and audit when a transaction fails', async () => {
    const { db, projects, pool } = await setup();
    await expect(db.transaction(async (client) => {
      await projects.createProject({
        code: 'ROLLBACK', nameAr: 'تراجع', nameEn: 'Rollback', legalEntityId: entityId, currency: 'EGP',
      }, actor, client);
      throw new Error('force rollback');
    })).rejects.toThrow('force rollback');
    const count = async (sql: string) => Number((await pool.query(sql)).rows[0].count);
    expect(await count("SELECT count(*)::int AS count FROM projects WHERE code='ROLLBACK'")).toBe(0);
    expect(await count("SELECT count(*)::int AS count FROM audit_events WHERE after_snapshot->>'code'='ROLLBACK'")).toBe(0);
  });

  it('rejects temporary actor headers in production', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const guard = new ActorHeadersGuard();
      const ctx = { switchToHttp: () => ({ getRequest: () => ({ header: (n: string) => n === 'x-actor-id' ? 'admin' : undefined }) }) } as never;
      expect(() => guard.canActivate(ctx)).toThrow('disabled outside development');
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous;
    }
  });

  it('defines updated_at triggers and required indexes in migration 0002', () => {
    const sql = readFileSync(join(__dirname, '../../../database/migrations/0002_review_hardening.sql'), 'utf8');
    expect(sql).toContain('offline_operations(status, created_at)');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS sync_conflicts_operation_id_unique_idx');
    for (const table of ['legal_entities', 'branches', 'projects', 'sites', 'offline_operations', 'sync_conflicts']) {
      expect(sql).toContain(`BEFORE UPDATE ON ${table}`);
    }
  });

  it('returns failed for a missing-field offline operation and continues the batch', async () => {
    const { offline } = await setup();
    const results = await offline.sync([
      { operationId: '12121212-1212-4121-8121-121212121213', idempotencyKey: 'missing-entity', type: 'project.create',
        payload: { code: 'NOENT', nameAr: 'ناقص', nameEn: 'Missing', currency: 'EGP' }, clientCreatedAt: new Date().toISOString() },
      { operationId: '12121212-1212-4121-8121-121212121214', idempotencyKey: 'after-missing', type: 'project.create',
        payload: { code: 'AFTER', nameAr: 'بعد', nameEn: 'After', legalEntityId: entityId, currency: 'EGP' }, clientCreatedAt: new Date().toISOString() },
    ], actor);
    expect(results.map(r => r.status)).toEqual(['failed', 'synced']);
    expect(results[0].message).toContain('legalEntityId is required');
  });

  it('allows the same idempotency key under different legal entities', async () => {
    const { offline } = await setup();
    const make = (operationId: string, legalEntityId: string, code: string) => ({
      operationId, idempotencyKey: 'shared-key', type: 'project.create' as const,
      payload: { code, nameAr: 'مشترك', nameEn: 'Shared', legalEntityId, currency: 'EGP' },
      clientCreatedAt: new Date().toISOString(),
    });
    const first = await offline.sync([make('13131313-1313-4131-8131-131313131313', entityId, 'SHARE-A')], actor);
    const second = await offline.sync([make('14141414-1414-4141-8141-141414141414', otherEntityId, 'SHARE-B')], actor);
    expect(first[0].status).toBe('synced');
    expect(second[0].status).toBe('synced');
  });

  it('returns a clear 400 for a project with a nonexistent legal entity', async () => {
    const { projects } = await setup();
    await expect(projects.createProject({
      code: 'BADENT', nameAr: 'كيان', nameEn: 'Bad Entity',
      legalEntityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', currency: 'EGP',
    }, actor)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Legal entity does not exist') });
  });

  it('runs organization master data vertically with scope, version, archive, and audit', async () => {
    const { organization, pool } = await setup();
    const entity = await organization.createLegalEntity({
      code: 'NEWCO', nameAr: 'شركة جديدة', nameEn: 'New Co', countryCode: 'EG', baseCurrency: 'EGP',
    }, actor);
    const branch = await organization.createBranch({ legalEntityId: entity.id, code: 'HQ', nameAr: 'الرئيسي', nameEn: 'HQ' }, actor);
    const department = await organization.createDepartment({
      legalEntityId: entity.id, branchId: branch.id, code: 'ENG', nameAr: 'الهندسة', nameEn: 'Engineering',
    }, actor);
    expect(await organization.listDepartments(entity.id)).toHaveLength(1);
    expect(await organization.listDepartments(otherEntityId)).toHaveLength(0);
    const updated = await organization.updateDepartment(department.id, {
      legalEntityId: entity.id, expectedVersion: 1, nameEn: 'Engineering Office',
    }, actor);
    expect(updated.version).toBe(2);
    const archived = await organization.archiveDepartment(department.id, entity.id, 2, actor);
    expect(archived.status).toBe('archived');
    const audits = await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE legal_entity_id=$1", [entity.id]);
    expect(Number(audits.rows[0].count)).toBeGreaterThanOrEqual(5);
  });

  it('documents duplicate-conflict preflight and composite idempotency in migrations', () => {
    const m2 = readFileSync(join(__dirname, '../../../database/migrations/0002_review_hardening.sql'), 'utf8');
    const m3 = readFileSync(join(__dirname, '../../../database/migrations/0003_organization_and_idempotency_scope.sql'), 'utf8');
    expect(m2).toContain('duplicate operation_id rows');
    expect(m3).toContain('offline_operations(legal_entity_id, idempotency_key)');
  });

  it('validates legalEntityId query values as UUIDs', () => {
    expect(() => legalEntityId('abc')).toThrow('legalEntityId must be a UUID');
    expect(legalEntityId(entityId)).toBe(entityId);
  });

  it('returns 409 for duplicate organization codes', async () => {
    const { organization } = await setup();
    await expect(organization.createLegalEntity({ code: 'DEMO', nameAr: 'مكرر', nameEn: 'Duplicate', countryCode: 'EG', baseCurrency: 'EGP' }, actor))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining('Legal entity code already exists') });
    const branch = await organization.createBranch({ legalEntityId: entityId, code: 'DUP', nameAr: 'فرع', nameEn: 'Branch' }, actor);
    expect(branch.code).toBe('DUP');
    await expect(organization.createBranch({ legalEntityId: entityId, code: 'DUP', nameAr: 'فرع', nameEn: 'Branch' }, actor))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining('Branch code already exists') });
    await organization.createDepartment({ legalEntityId: entityId, code: 'DUPD', nameAr: 'إدارة', nameEn: 'Dept' }, actor);
    await expect(organization.createDepartment({ legalEntityId: entityId, code: 'DUPD', nameAr: 'إدارة', nameEn: 'Dept' }, actor))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining('Department code already exists') });
  });

  it('blocks archiving a legal entity with dependencies', async () => {
    const { organization } = await setup();
    await organization.createBranch({ legalEntityId: entityId, code: 'DEP', nameAr: 'فرع', nameEn: 'Branch' }, actor);
    await expect(organization.archiveLegalEntity(entityId, 1, actor))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining('cannot be archived') });
  });

  it('runs parties and contacts vertically with roles, scope, primary contact, and audit', async () => {
    const { parties, pool } = await setup();
    const party = await parties.createParty({
      legalEntityId: entityId, code: 'CLIENT-1', partyType: 'company', nameAr: 'عميل', nameEn: 'Client',
      roles: ['client', 'partner'],
    }, actor);
    expect(party.roles).toEqual(['client', 'partner']);
    expect(await parties.listParties(otherEntityId)).toHaveLength(0);
    await expect(parties.createParty({
      legalEntityId: entityId, code: 'CLIENT-1', partyType: 'company', nameAr: 'عميل', nameEn: 'Client', roles: ['client'],
    }, actor)).rejects.toMatchObject({ status: 409 });
    const first = await parties.createContact({ legalEntityId: entityId, partyId: party.id, name: 'First', email: 'first@example.com', isPrimary: true }, actor);
    const second = await parties.createContact({ legalEntityId: entityId, partyId: party.id, name: 'Second', isPrimary: true }, actor);
    const contacts = await parties.listContacts(party.id, entityId);
    expect(contacts.find(c => c.id === first.id)?.isPrimary).toBe(false);
    expect(contacts.find(c => c.id === second.id)?.isPrimary).toBe(true);
    const archived = await parties.archiveContact(second.id, party.id, entityId, second.version, actor);
    expect(archived.status).toBe('archived');
    const audits = await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE entity_type IN ('party','party_contact')");
    expect(Number(audits.rows[0].count)).toBeGreaterThanOrEqual(4);
    const exported = await parties.exportPartiesCsv(entityId, 'CLIENT', actor);
    expect(exported.csv.split('\r\n')[0]).toContain('party_type');
    expect(exported.csv).toContain('CLIENT-1');
    expect(exported.total).toBe(1);
    await parties.createParty({ legalEntityId: entityId, code: 'FORMULA', partyType: 'company', nameAr: 'صيغة', nameEn: '=2+2', roles: ['supplier'] }, actor);
    const formulaExport = await parties.exportPartiesCsv(entityId, 'FORMULA', actor);
    expect(formulaExport.csv).toContain(`"'=2+2"`);
    const bulkValues = Array.from({ length: 1001 }, (_, i) => `('00000000-0000-4000-8000-${String(i).padStart(12, '0')}'::uuid,'${entityId}'::uuid,'BULK-${i}','company','Bulk','Bulk','active','test','test')`).join(',');
    await pool.query(`INSERT INTO parties(id,legal_entity_id,code,party_type,name_ar,name_en,status,created_by,updated_by) VALUES ${bulkValues}`);
    const truncatedExport = await parties.exportPartiesCsv(entityId, 'BULK-', actor);
    expect(truncatedExport.truncated).toBe(true);
    expect(truncatedExport.total).toBe(1001);
    expect(truncatedExport.rowCount).toBe(1000);
    expect(truncatedExport.csv).toContain('# truncated');
  });

  it('drops legacy idempotency constraints through pg_constraint and documents NULL scope', () => {
    const m3 = readFileSync(join(__dirname, '../../../database/migrations/0003_organization_and_idempotency_scope.sql'), 'utf8');
    expect(m3).toContain('pg_constraint');
    expect(m3).toContain('legal_entity_id IS NULL');
    expect(m3).toContain('array_length(con.conkey, 1) = 1');
  });

  it('enforces one primary contact and reference-data vertical', async () => {
    const { reference, auditSearch, pool } = await setup();
    const m5 = readFileSync(join(__dirname, '../../../database/migrations/0005_reference_data.sql'), 'utf8');
    const m4 = readFileSync(join(__dirname, '../../../database/migrations/0004_parties_contacts.sql'), 'utf8');
    expect(m5).toContain("WHERE is_primary AND status='active'");
    expect(m5).toContain('tax_id is intentionally NOT unique');
    expect(m4).not.toContain('legal_entities_code_unique_idx');
    await reference.createCountry({ code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' }, actor);
    await expect(reference.createCountry({ code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' }, actor)).rejects.toMatchObject({ status: 409 });
    await reference.createCurrency({ code: 'EGP', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound', symbol: 'E£' }, actor);
    await reference.createCurrency({ code: 'USD', nameAr: 'دولار', nameEn: 'US Dollar', symbol: '$' }, actor);
    const unit = await reference.createUnit({ code: 'M3', nameAr: 'متر مكعب', nameEn: 'Cubic Meter', symbol: 'm³', category: 'volume' }, actor);
    expect(unit.code).toBe('M3');
    const rate = await reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 50.25, effectiveDate: '2026-12-21',
    }, actor);
    expect(rate.rate).toBe(50.25);
    expect(await reference.listExchangeRates(otherEntityId)).toHaveLength(0);
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 51, effectiveDate: '2026-12-21',
    }, actor)).rejects.toMatchObject({ status: 409 });
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 500, effectiveDate: '2026-12-22',
    }, actor)).rejects.toMatchObject({ status: 409 });
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'usd', toCurrency: 'egp', rate: 500, effectiveDate: '2026-12-22',
    }, actor)).rejects.toMatchObject({ status: 409 });
    const confirmed = await reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 500, effectiveDate: '2026-12-22', confirmOutlier: true,
    }, actor);
    expect(confirmed.rate).toBe(500);
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'EUR', toCurrency: 'EGP', rate: 2000000, effectiveDate: '2026-12-22',
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'EGP', toCurrency: 'USD', rate: 0.02, effectiveDate: '2026-12-23',
    }, actor)).rejects.toMatchObject({ status: 409 });
    // Backdating: outlier dated before all existing rates is checked against nearest after.
    await expect(reference.createExchangeRate({
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 5, effectiveDate: '2020-01-01',
    }, actor)).rejects.toMatchObject({ status: 409 });
    // Update path: outlier update rejected, confirmed update audited distinctly.
    await expect(reference.updateExchangeRate(rate.id, {
      legalEntityId: entityId, expectedVersion: rate.version, rate: 5000,
    }, actor)).rejects.toMatchObject({ status: 409 });
    const updated = await reference.updateExchangeRate(rate.id, {
      legalEntityId: entityId, expectedVersion: rate.version, rate: 5000, confirmOutlier: true,
    }, actor);
    expect(updated.rate).toBe(5000);
    const outlierAudits = await auditSearch.audit(entityId, { action: 'exchange_rate.updated_outlier' });
    expect(outlierAudits.items).toHaveLength(1);
    const createdAudits = await auditSearch.audit(entityId, { action: 'exchange_rate.created_outlier' });
    expect(createdAudits.items).toHaveLength(1);
    const exported = await auditSearch.auditCsv(entityId, { action: 'exchange_rate.created_outlier' }, actor);
    expect(exported.csv.split('\r\n')[0]).toContain('actor_role');
    expect(exported.csv).toContain('exchange_rate.created_outlier');
    expect(exported.truncated).toBe(false);
    await pool.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id) VALUES('00000000-0000-4000-8000-000000000099'::uuid,$1,'=2+2','permission:audit.read','test.formula','test','x')`, [entityId]);
    const formula = await auditSearch.auditCsv(entityId, { action: 'test.formula' }, actor);
    expect(formula.csv).toContain(`"'=2+2"`);
    const exportAudits = await auditSearch.audit(entityId, { action: 'audit.exported' });
    expect(exportAudits.items.length).toBeGreaterThanOrEqual(2);
  });

  it('updates/archives reference data with global audit and validates dates', async () => {
    const { reference, pool } = await setup();
    await reference.createCountry({ code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' }, actor);
    const country = await reference.updateCountry('EG', { expectedVersion: 1, nameEn: 'Arab Republic of Egypt' }, actor);
    expect(country.version).toBe(2);
    expect((await reference.archiveCountry('EG', 2, actor)).status).toBe('archived');
    await reference.createCurrency({ code: 'EGP', nameAr: 'جنيه', nameEn: 'Pound' }, actor);
    await reference.createCurrency({ code: 'USD', nameAr: 'دولار', nameEn: 'Dollar' }, actor);
    expect((await reference.archiveCurrency('USD', 1, actor)).status).toBe('archived');
    const unit = await reference.createUnit({ code: 'M', nameAr: 'متر', nameEn: 'Meter', symbol: 'm', category: 'length' }, actor);
    expect((await reference.archiveUnit(unit.id, 1, actor)).status).toBe('archived');
    const rate = await reference.createExchangeRate({ legalEntityId: entityId, fromCurrency: 'EGP', toCurrency: 'USD', rate: 0.02, effectiveDate: '2026-12-21' }, actor);
    const updatedRate = await reference.updateExchangeRate(rate.id, { legalEntityId: entityId, expectedVersion: 1, rate: 0.021 }, actor);
    expect(updatedRate.rate).toBe(0.021);
    expect((await reference.archiveExchangeRate(rate.id, entityId, 2, actor)).status).toBe('archived');
    const globalAudits = await pool.query('SELECT count(*)::int AS count FROM audit_events WHERE legal_entity_id IS NULL');
    expect(Number(globalAudits.rows[0].count)).toBeGreaterThanOrEqual(6);
    const dto = Object.assign(new CreateExchangeRateDto(), {
      legalEntityId: entityId, fromCurrency: 'USD', toCurrency: 'EGP', rate: 50, effectiveDate: '2026-13-45',
    });
    const errors = await validate(dto);
    expect(errors.some(e => e.property === 'effectiveDate')).toBe(true);
  });

  it('runs catalog master data vertically', async () => {
    const { catalog, reference, pool } = await setup();
    const unit = await reference.createUnit({ code: 'M3', nameAr: 'متر مكعب', nameEn: 'Cubic Meter', symbol: 'm³', category: 'volume' }, actor);
    const material = await catalog.create({ legalEntityId: entityId, itemType: 'material', code: 'CONC-C30', nameAr: 'خرسانة C30', nameEn: 'Concrete C30', category: 'concrete', unitId: unit.id }, actor);
    await catalog.create({ legalEntityId: entityId, itemType: 'equipment_type', code: 'EXC-20T', nameAr: 'حفار 20 طن', nameEn: '20t Excavator', category: 'earthworks' }, actor);
    await catalog.create({ legalEntityId: entityId, itemType: 'trade', code: 'CARP', nameAr: 'نجار', nameEn: 'Carpenter', category: 'labor' }, actor);
    expect(await catalog.list(entityId)).toHaveLength(3);
    expect(await catalog.list(otherEntityId)).toHaveLength(0);
    const catalogExport = await catalog.exportCsv(entityId, 'material', 'CONC', actor);
    expect(catalogExport.csv).toContain('CONC-C30');
    expect(catalogExport.total).toBe(1);
    const bulkCatalog = Array.from({ length: 1001 }, (_, i) => `('00000000-0000-4000-8000-${String(i).padStart(12, '0')}'::uuid,'${entityId}'::uuid,'material','BULK-${i}','Bulk','Bulk','bulk','active','test','test')`).join(',');
    await pool.query(`INSERT INTO catalog_items(id,legal_entity_id,item_type,code,name_ar,name_en,category,status,created_by,updated_by) VALUES ${bulkCatalog}`);
    const truncatedCatalog = await catalog.exportCsv(entityId, 'material', 'BULK-', actor);
    expect(truncatedCatalog.truncated).toBe(true);
    expect(truncatedCatalog.total).toBe(1001);
    expect(truncatedCatalog.rowCount).toBe(1000);
    expect(truncatedCatalog.csv).toContain('# truncated');
    await expect(catalog.create({ legalEntityId: entityId, itemType: 'material', code: 'CONC-C30', nameAr: 'خرسانة', nameEn: 'Concrete', category: 'concrete' }, actor))
      .rejects.toMatchObject({ status: 409 });
    expect((await catalog.archive(material.id, entityId, 1, actor)).status).toBe('archived');
  });

  it('separates demo seed and validates catalog unit/type', async () => {
    const { catalog, reference, pool } = await setup();
    delete process.env.ALLOW_DEMO_SEED;
    await expect(seedDemo(pool as never)).rejects.toThrow('Demo seed is disabled');
    expect(() => catalog.list(entityId, 'wrong')).toThrow('itemType must be');
    const unit = await reference.createUnit({ code: 'OLD', nameAr: 'قديمة', nameEn: 'Old', symbol: 'old', category: 'quantity' }, actor);
    await reference.archiveUnit(unit.id, 1, actor);
    await expect(catalog.create({ legalEntityId: entityId, itemType: 'material', code: 'OLD-U', nameAr: 'مادة', nameEn: 'Material', category: 'test', unitId: unit.id }, actor))
      .rejects.toMatchObject({ status: 400, message: expect.stringContaining('archived') });
  });

  it('runs documents metadata and versions vertically', async () => {
    const { documents, projects } = await setup();
    const project = await projects.createProject({ code: 'DOC-P', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const doc = await documents.create({
      legalEntityId: entityId, projectId: project.id, documentType: 'contract',
      titleAr: 'عقد', titleEn: 'Contract', referenceCode: 'DOC-001',
    }, actor);
    expect(await documents.list(otherEntityId)).toHaveLength(0);
    const sha = 'a'.repeat(64);
    const v1 = await documents.createVersion(doc.id, {
      legalEntityId: entityId, fileName: 'contract.pdf', mimeType: 'application/pdf', sizeBytes: 1234, sha256: sha,
    }, actor);
    expect(v1.versionNumber).toBe(1);
    await expect(documents.createVersion(doc.id, {
      legalEntityId: entityId, fileName: 'contract-copy.pdf', mimeType: 'application/pdf', sizeBytes: 1234, sha256: sha,
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect((await documents.archive(doc.id, entityId, 1, actor)).status).toBe('archived');
  });

  it('validates document update scope, archived versions, and filters', async () => {
    const { documents, projects } = await setup();
    const project = await projects.createProject({ code: 'DOC-F', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const otherProject = await projects.createProject({ code: 'DOC-O', nameAr: 'آخر', nameEn: 'Other', legalEntityId: otherEntityId, currency: 'EGP' }, actor);
    const doc = await documents.create({ legalEntityId: entityId, projectId: project.id, documentType: 'drawing', titleAr: 'رسم', titleEn: 'Drawing' }, actor);
    await expect(documents.update(doc.id, { legalEntityId: entityId, expectedVersion: 1, projectId: otherProject.id }, actor))
      .rejects.toMatchObject({ status: 400, message: expect.stringContaining('scope does not belong') });
    expect(await documents.list(entityId, '', { projectId: project.id })).toHaveLength(1);
    expect(await documents.list(entityId, '', { projectId: otherProject.id })).toHaveLength(0);
    await documents.archive(doc.id, entityId, 1, actor);
    await expect(documents.createVersion(doc.id, {
      legalEntityId: entityId, fileName: 'drawing.pdf', mimeType: 'application/pdf', sizeBytes: 10, sha256: 'b'.repeat(64),
    }, actor)).rejects.toMatchObject({ status: 409, message: expect.stringContaining('archived document') });
  });

  it('runs workflow tasks, comments, transitions, and notifications vertically', async () => {
    const { workflow, projects } = await setup();
    const project = await projects.createProject({ code: 'WF-P', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const task = await workflow.create({
      legalEntityId: entityId, projectId: project.id, titleAr: 'مراجعة', titleEn: 'Review', assigneeId: 'user-1', priority: 'high',
    }, actor);
    expect(await workflow.notifications(entityId, { id: 'user-1', role: 'admin' }, true)).toHaveLength(1);
    await expect(workflow.update(task.id, { legalEntityId: entityId, expectedVersion: 1, status: 'done' }, actor))
      .rejects.toMatchObject({ status: 409 });
    const started = await workflow.update(task.id, { legalEntityId: entityId, expectedVersion: 1, status: 'in_progress' }, actor);
    expect(started.status).toBe('in_progress');
    await workflow.createComment(task.id, entityId, 'بدأت المراجعة', actor);
    expect(await workflow.listComments(task.id, entityId)).toHaveLength(1);
    const notes = await workflow.notifications(entityId, { id: 'user-1', role: 'admin' }, true);
    expect(notes.length).toBeGreaterThanOrEqual(3);
    expect((await workflow.markNotificationRead(notes[0].id, entityId, { id: 'user-1', role: 'admin' })).readAt).toBeTruthy();
    expect(await workflow.list(otherEntityId)).toHaveLength(0);
  });

  it('scopes notifications to actor, merges updates, audits comments, and searches', async () => {
    const { workflow, auditSearch, projects } = await setup();
    const project = await projects.createProject({ code: 'SRCH-1', nameAr: 'مشروع بحث', nameEn: 'Search Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const selfTask = await workflow.create({ legalEntityId: entityId, projectId: project.id, titleAr: 'مهمتي', titleEn: 'Mine', assigneeId: actor.id }, actor);
    expect(await workflow.notifications(entityId, actor, true)).toHaveLength(0);
    const reassigned = await workflow.update(selfTask.id, {
      legalEntityId: entityId, expectedVersion: 1, assigneeId: 'user-2', status: 'in_progress',
    }, actor);
    const user2 = { id: 'user-2', role: 'admin' as const };
    const notes = await workflow.notifications(entityId, user2, true);
    expect(notes).toHaveLength(1);
    expect(notes[0].type).toBe('task.updated');
    await expect(workflow.markNotificationRead(notes[0].id, entityId, actor)).rejects.toMatchObject({ status: 404 });
    await workflow.createComment(reassigned.id, entityId, 'تعليق موثق', actor);
    const audit = await auditSearch.audit(entityId, { entityType: 'task_comment' });
    expect(audit.items.some((event) => event.action === 'task_comment.created')).toBe(true);
    expect((await auditSearch.search(entityId, 'SRCH')).some((result) => result.type === 'project')).toBe(true);
    expect(await auditSearch.search(otherEntityId, 'SRCH')).toHaveLength(0);
  });

  it('paginates audit by date, escapes search wildcards, includes sites, and runs employees', async () => {
    const { auditSearch, employees, projects } = await setup();
    const project = await projects.createProject({ code: 'EMP-P', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    await projects.createSite({ projectId: project.id, legalEntityId: entityId, code: 'SITE-X', nameAr: 'موقع', nameEn: 'Site' }, actor);
    expect((await auditSearch.search(entityId, 'SITE-X')).some((result) => result.type === 'site')).toBe(true);
    expect(await auditSearch.search(entityId, '%%')).toHaveLength(0);
    const employee = await employees.create({
      legalEntityId: entityId, code: 'EMP-001', nameAr: 'موظف', nameEn: 'Employee', jobTitle: 'Engineer', email: 'employee@example.com',
    }, actor);
    await expect(employees.create({ legalEntityId: entityId, code: 'EMP-001', nameAr: 'آخر', nameEn: 'Other' }, actor))
      .rejects.toMatchObject({ status: 409 });
    expect((await auditSearch.search(entityId, 'EMP-001')).some((result) => result.type === 'employee')).toBe(true);
    expect((await employees.archive(employee.id, entityId, 1, actor)).status).toBe('archived');
    const page = await auditSearch.audit(entityId, { from: '2000-01-01', to: '2100-01-01', limit: 2, offset: 0 });
    expect(page.items).toHaveLength(2);
    expect(page.total).toBeGreaterThan(2);
    expect(page.limit).toBe(2);
  });

  it('runs roles, permissions, scoped assignments, and actor checks vertically', async () => {
    const { roles, projects } = await setup();
    const project = await projects.createProject({ code: 'ROLE-P', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const role = await roles.create({
      legalEntityId: entityId, code: 'PM', nameAr: 'مدير مشروع', nameEn: 'Project Manager',
      permissions: ['projects.read', 'projects.write', 'tasks.write'],
    }, actor);
    expect(role.permissions).toContain('projects.write');
    await expect(roles.create({ legalEntityId: entityId, code: 'PM', nameAr: 'مكرر', nameEn: 'Duplicate' }, actor))
      .rejects.toMatchObject({ status: 409 });
    const assignment = await roles.createAssignment({
      legalEntityId: entityId, roleId: role.id, actorId: 'user-9', projectId: project.id,
    }, actor);
    const user9 = { id: 'user-9', role: 'viewer' as const };
    expect((await roles.check(entityId, user9, 'projects.write', project.id)).allowed).toBe(true);
    expect((await roles.check(entityId, user9, 'audit.read', project.id)).allowed).toBe(false);
    expect((await roles.check(otherEntityId, user9, 'projects.write', project.id)).allowed).toBe(false);
    await roles.archiveAssignment(assignment.id, entityId, actor);
    expect((await roles.check(entityId, user9, 'projects.write', project.id)).allowed).toBe(false);
  });

  it('validates employee department branch, shared search escaping, audit total, and user profiles', async () => {
    const { organization, employees, auditSearch, userProfiles } = await setup();
    const branchA = await organization.createBranch({ legalEntityId: entityId, code: 'A', nameAr: 'أ', nameEn: 'A' }, actor);
    const branchB = await organization.createBranch({ legalEntityId: entityId, code: 'B', nameAr: 'ب', nameEn: 'B' }, actor);
    const departmentB = await organization.createDepartment({ legalEntityId: entityId, branchId: branchB.id, code: 'DEPT-B', nameAr: 'قسم ب', nameEn: 'Dept B' }, actor);
    await expect(employees.create({
      legalEntityId: entityId, branchId: branchA.id, departmentId: departmentB.id,
      code: 'EMP-BAD', nameAr: 'موظف', nameEn: 'Employee',
    }, actor)).rejects.toMatchObject({ status: 400 });
    const employee = await employees.create({
      legalEntityId: entityId, branchId: branchB.id, departmentId: departmentB.id,
      code: 'EMP-OK', nameAr: 'موظف', nameEn: 'Employee',
    }, actor);
    expect(await employees.list(entityId, '%%')).toHaveLength(0);
    const secondPage = await auditSearch.audit(entityId, { limit: 2, offset: 2 });
    expect(secondPage.total).toBeNull();
    const profile = await userProfiles.create({
      legalEntityId: entityId, actorId: 'user-9', employeeId: employee.id,
      displayNameAr: 'مستخدم', displayNameEn: 'User', email: 'user@example.com',
    }, actor);
    await expect(userProfiles.create({
      legalEntityId: entityId, actorId: 'user-9', displayNameAr: 'مكرر', displayNameEn: 'Duplicate',
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect((await userProfiles.archive(profile.id, entityId, 1, actor)).status).toBe('archived');
  });

  it('blocks archiving a role with active assignments and runs cost centers', async () => {
    const { roles, costCenters, projects } = await setup();
    const role = await roles.create({ legalEntityId: entityId, code: 'USED', nameAr: 'مستخدم', nameEn: 'Used', permissions: ['tasks.read'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: role.id, actorId: 'user-1' }, actor);
    await expect(roles.archive(role.id, entityId, 1, actor)).rejects.toMatchObject({
      status: 409, response: { activeAssignments: 1 },
    });
    const project = await projects.createProject({ code: 'CC-P', nameAr: 'مشروع', nameEn: 'Project', legalEntityId: entityId, currency: 'EGP' }, actor);
    const center = await costCenters.create({
      legalEntityId: entityId, projectId: project.id, code: 'CC-100',
      nameAr: 'مركز تكلفة', nameEn: 'Cost Center',
    }, actor);
    await expect(costCenters.create({
      legalEntityId: entityId, code: 'CC-100', nameAr: 'مكرر', nameEn: 'Duplicate',
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect((await costCenters.archive(center.id, entityId, 1, actor)).status).toBe('archived');
  });

  it('runs numbering rules with atomic generation and scope uniqueness', async () => {
    const { numbering } = await setup();
    const rule = await numbering.create({
      legalEntityId: entityId, documentType: 'document', prefix: 'DOC-', padding: 4, nextValue: 7,
    }, actor);
    await expect(numbering.create({
      legalEntityId: entityId, documentType: 'document', prefix: 'DUP-',
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect((await numbering.generate(rule.id, entityId, actor)).formatted).toBe('DOC-0007');
    expect((await numbering.generate(rule.id, entityId, actor)).formatted).toBe('DOC-0008');
    await numbering.archive(rule.id, entityId, 1, actor);
    await expect(numbering.generate(rule.id, entityId, actor)).rejects.toMatchObject({ status: 404 });
  });

  it('runs identity login with sessions, revoke, password change, and TOTP', async () => {
    const { auth, pool } = await setup();
    await expect(auth.createUser({ legalEntityId: entityId, actorId: 'weak', email: 'weak@example.com', password: 'short' })).rejects.toMatchObject({ status: 400 });
    const user = await auth.createUser({ legalEntityId: entityId, actorId: 'admin-1', email: 'Admin@Example.com', password: 'StrongPass123' });
    const login = await auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'StrongPass123', deviceId: 'device-1', deviceName: 'Laptop' });
    expect(login.accessToken).toBeTruthy();
    expect((await auth.resolveAccessToken(login.accessToken))?.actorId).toBe('admin-1');
    const refreshed = await auth.refresh(login.refreshToken);
    expect(await auth.resolveAccessToken(login.accessToken)).toBeNull();
    expect((await auth.listSessions(user.id)).length).toBeGreaterThanOrEqual(2);
    await auth.revokeDevice(user.id, 'device-1');
    expect(await auth.resolveAccessToken(refreshed.accessToken)).toBeNull();
    const login2 = await auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'StrongPass123', deviceId: 'device-2' });
    const enrollment = await auth.enrollTotp(user.id);
    const enrollmentCode = totpCode(enrollment.secret);
    const enrollmentSession = await auth.resolveAccessToken(login2.accessToken);
    const verified = await auth.verifyTotpEnrollment(user.id, enrollmentCode, String(enrollmentSession?.sessionId));
    expect(verified.recoveryCodes).toHaveLength(8);
    await expect(auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'StrongPass123', deviceId: 'device-3' })).rejects.toMatchObject({ status: 401 });
    await expect(auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'StrongPass123', deviceId: 'device-3', totpCode: enrollmentCode })).rejects.toMatchObject({ status: 401 });
    const loginRecovery = await auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'StrongPass123', deviceId: 'device-4', recoveryCode: verified.recoveryCodes[0] });
    expect(loginRecovery.accessToken).toBeTruthy();
    await auth.changePassword(user.id, 'StrongPass123', 'NewStrongPass456');
    expect(await auth.resolveAccessToken(login2.accessToken)).toBeNull();
    expect(await auth.resolveAccessToken(loginRecovery.accessToken)).toBeNull();
    await auth.forgotPassword(entityId, 'admin@example.com');
    const outbox = await pool.query(`SELECT payload FROM auth_outbox WHERE kind='password_reset' ORDER BY created_at DESC LIMIT 1`);
    const payload = typeof outbox.rows[0].payload === 'string' ? JSON.parse(outbox.rows[0].payload) : outbox.rows[0].payload;
    expect(payload.resetToken).toBeUndefined();
    await auth.resetPassword(decryptSecret(payload.resetTokenEncrypted), 'ResetStrongPass789');
    const login3 = await auth.login({ legalEntityId: entityId, email: 'admin@example.com', password: 'ResetStrongPass789', deviceId: 'device-5', recoveryCode: verified.recoveryCodes[1] });
    expect(login3.accessToken).toBeTruthy();
  }, 60000);

  it('denies full session to admin without TOTP and enforces Bearer scope in PermissionGuard', async () => {
    const { auth, pool, db } = await setup();
    await pool.query(`INSERT INTO user_profiles(id,legal_entity_id,actor_id,display_name_ar,display_name_en,status,created_by,updated_by) VALUES('00000000-0000-4000-8000-000000000101'::uuid,$1,'boss','مدير','Boss','active','test','test')`, [entityId]);
    await pool.query(`INSERT INTO roles(id,legal_entity_id,code,name_ar,name_en,status,created_by,updated_by) VALUES('00000000-0000-4000-8000-000000000102'::uuid,$1,'ADMIN','مدير','Admin','active','test','test')`, [entityId]);
    await pool.query(`INSERT INTO role_permissions(role_id,permission_key) VALUES('00000000-0000-4000-8000-000000000102'::uuid,'roles.manage')`);
    await pool.query(`INSERT INTO role_assignments(id,legal_entity_id,role_id,actor_id,status,created_by) VALUES('00000000-0000-4000-8000-000000000103'::uuid,$1,'00000000-0000-4000-8000-000000000102'::uuid,'boss','active','test')`, [entityId]);
    const boss = await auth.createUser({ legalEntityId: entityId, actorId: 'boss', email: 'boss@example.com', password: 'StrongPass123' });
    const login = await auth.login({ legalEntityId: entityId, email: 'boss@example.com', password: 'StrongPass123', deviceId: 'boss-device' });
    expect(login.scope).toBe('totp_enrolment');
    expect(login.totpEnrollmentRequired).toBe(true);
    const guard = new PermissionGuard({ getAllAndOverride: () => 'master_data.read' } as never, db);
    const ctx = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({
      header: (n: string) => n === 'authorization' ? `Bearer ${login.accessToken}` : undefined,
      query: { legalEntityId: entityId }, body: {}, originalUrl: '/api/v1/parties',
    }) }) } as never;
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 403 });
    const bypassCtx = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({
      header: (n: string) => n === 'authorization' ? `Bearer ${login.accessToken}` : undefined,
      query: { legalEntityId: entityId }, body: {}, originalUrl: `/api/v1/parties?legalEntityId=${entityId}&x=/auth/totp/verify`,
    }) }) } as never;
    await expect(guard.canActivate(bypassCtx)).rejects.toMatchObject({ status: 403 });
    const bossSession = await auth.resolveAccessToken(login.accessToken);
    await auth.verifyTotpEnrollment(boss.id, totpCode((login as { totpSecret: string }).totpSecret), String(bossSession?.sessionId));
    expect((await auth.resolveAccessToken(login.accessToken))?.scope).toBe('full');
  }, 60000);

  it('enforces authority limits by scope, version, and archive', async () => {
    const { authority, roles, projects, userProfiles, organization, pool } = await setup();
    const projectA = await projects.createProject({ code: 'AUTH-A', nameAr: 'مشروع أ', nameEn: 'Project A', legalEntityId: entityId, currency: 'EGP' }, actor);
    const projectB = await projects.createProject({ code: 'AUTH-B', nameAr: 'مشروع ب', nameEn: 'Project B', legalEntityId: entityId, currency: 'EGP' }, actor);
    const branch = await organization.createBranch({ legalEntityId: entityId, code: 'BR-A', nameAr: 'فرع', nameEn: 'Branch A' }, actor);
    const department = await organization.createDepartment({ legalEntityId: entityId, branchId: branch.id, code: 'DP-A', nameAr: 'قسم', nameEn: 'Dept A' }, actor);
    await userProfiles.create({ legalEntityId: entityId, actorId: 'requester-1', displayNameAr: 'طالب', displayNameEn: 'Requester' }, actor);

    const requesterRole = await roles.create({ legalEntityId: entityId, code: 'REQ', nameAr: 'طالب اعتماد', nameEn: 'Requester', permissions: ['finance.request'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: requesterRole.id, actorId: 'requester-1' }, actor);
    const requester = { id: 'requester-1', role: 'viewer' as const };

    await expect(authority.createLimit({ legalEntityId: entityId, operation: 'payment.release', currency: 'EGP', maxAmount: 100 }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, actorId: 'requester-1', operation: 'payment.release', currency: 'EGP', maxAmount: 100 }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createLimit({ legalEntityId: entityId, actorId: 'ghost-actor', operation: 'payment.release', currency: 'EGP', maxAmount: 100 }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, operation: 'payment.release', currency: 'EGP', maxAmount: 100, projectId: '00000000-0000-4000-8000-000000000999' }, actor)).rejects.toMatchObject({ status: 400 });

    const entityLimit = await authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, operation: 'payment.release', currency: 'EGP', maxAmount: 10000 }, actor);
    const approverRole = await roles.create({ legalEntityId: entityId, code: 'APP', nameAr: 'معتمد', nameEn: 'Approver', permissions: ['finance.approve'] }, actor);
    await authority.createLimit({ legalEntityId: entityId, roleId: approverRole.id, operation: 'payment.release', currency: 'EGP', maxAmount: 50000 }, actor);
    await expect(authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, operation: 'payment.release', currency: 'EGP', maxAmount: 20000 }, actor))
      .rejects.toMatchObject({ status: 409 });
    const scopedLimit = await authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, operation: 'contract.award', currency: 'EGP', maxAmount: 100000, projectId: projectA.id }, actor);

    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 5000, currency: 'EGP' })))
      .toMatchObject({ allowed: true, level: 'level_1', source: 'role_limit', maxAmount: 10000 });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 20000, currency: 'EGP' })))
      .toMatchObject({ allowed: false, level: 'level_2', escalationTarget: null, highestEntityLimit: 50000 });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 20000, currency: 'USD' })))
      .toMatchObject({ allowed: false, level: 'level_3', escalationTarget: 'entity_owner' });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'contract.award', amount: 90000, currency: 'EGP', projectId: projectA.id })))
      .toMatchObject({ allowed: true, limitId: scopedLimit.id });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'contract.award', amount: 90000, currency: 'EGP', projectId: projectB.id })))
      .toMatchObject({ allowed: false, level: 'level_3' });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'contract.award', amount: 90000, currency: 'EGP' })))
      .toMatchObject({ allowed: false, level: 'level_3' });
    await expect(authority.evaluate({ id: 'nobody', role: 'viewer' }, { legalEntityId: entityId, operation: 'payment.release', amount: 1, currency: 'EGP' }))
      .rejects.toMatchObject({ status: 403 });
    await expect(authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 0, currency: 'EGP' }))
      .rejects.toMatchObject({ status: 400 });

    await expect(authority.updateLimit(entityLimit.id, { legalEntityId: entityId, expectedVersion: 99, maxAmount: 12000 }, actor))
      .rejects.toMatchObject({ status: 409 });
    const raised = await authority.updateLimit(entityLimit.id, { legalEntityId: entityId, expectedVersion: 1, maxAmount: 12000 }, actor);
    expect(raised).toMatchObject({ maxAmount: 12000, version: 2 });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 11000, currency: 'EGP' })).allowed).toBe(true);
    expect((await authority.archiveLimit(entityLimit.id, entityId, 2, actor)).status).toBe('archived');
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'payment.release', amount: 5000, currency: 'EGP' })).allowed).toBe(false);

    const branchRole = await roles.create({ legalEntityId: entityId, code: 'BR-READ', nameAr: 'قراءة فرع', nameEn: 'Branch reader', permissions: ['projects.read'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: branchRole.id, actorId: 'branch-reader', branchId: branch.id, departmentId: department.id }, actor);
    const branchReader = { id: 'branch-reader', role: 'viewer' as const };
    expect((await roles.check(entityId, branchReader, 'projects.read', undefined, undefined, branch.id, department.id)).allowed).toBe(true);
    expect((await roles.check(entityId, branchReader, 'projects.read')).allowed).toBe(false);
    expect((await roles.check(entityId, branchReader, 'projects.read', undefined, undefined, '00000000-0000-4000-8000-000000000999', department.id)).allowed).toBe(false);

    const audits = await pool.query(`SELECT action FROM audit_events WHERE entity_type='authority_limit' ORDER BY created_at`);
    expect(audits.rows.map(r => r.action).sort()).toEqual(['authority_limit.created', 'authority_limit.created', 'authority_limit.created', 'authority_limit.updated', 'authority_limit.updated']);
  }, 60000);

  it('bounds delegation to the delegator permissions, scope, and window', async () => {
    const { authority, roles, userProfiles, pool, db } = await setup();
    await userProfiles.create({ legalEntityId: entityId, actorId: 'head-1', displayNameAr: 'مدير', displayNameEn: 'Head' }, actor);
    await userProfiles.create({ legalEntityId: entityId, actorId: 'deputy-1', displayNameAr: 'نائب', displayNameEn: 'Deputy' }, actor);
    const headRole = await roles.create({ legalEntityId: entityId, code: 'HEAD', nameAr: 'مدير مالي', nameEn: 'Finance head', permissions: ['finance.request', 'finance.approve'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: headRole.id, actorId: 'head-1' }, actor);

    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'deputy-1',
      permissions: ['roles.manage'], reason: 'vacation coverage', endsAt: new Date(Date.now() + 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'deputy-1',
      permissions: ['finance.approve'], reason: 'short', endsAt: new Date(Date.now() + 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'deputy-1',
      permissions: ['finance.approve'], reason: 'annual leave coverage', endsAt: new Date(Date.now() + 120 * 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'head-1',
      permissions: ['finance.approve'], reason: 'self delegation attempt', endsAt: new Date(Date.now() + 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'no-profile',
      permissions: ['finance.approve'], reason: 'no profile delegate', endsAt: new Date(Date.now() + 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });
    const ghostRole = await roles.create({ legalEntityId: entityId, code: 'GHOST', nameAr: 'بلا ملف', nameEn: 'No profile', permissions: ['finance.approve'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: ghostRole.id, actorId: 'head-no-profile' }, actor);
    await expect(authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-no-profile', delegateActorId: 'deputy-1',
      permissions: ['finance.approve'], reason: 'delegator without profile', endsAt: new Date(Date.now() + 86400000).toISOString(),
    }, actor)).rejects.toMatchObject({ status: 400 });

    const active = await authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'deputy-1',
      permissions: ['finance.approve'], reason: 'annual leave coverage', endsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    }, actor);
    expect(active.permissions).toEqual(['finance.approve']);
    const deputy = { id: 'deputy-1', role: 'viewer' as const };
    expect((await roles.check(entityId, deputy, 'finance.approve')).allowed).toBe(true);
    expect((await roles.check(entityId, deputy, 'finance.request')).allowed).toBe(false);

    const guard = new PermissionGuard({ getAllAndOverride: () => 'finance.approve' } as never, db);
    const ctx = (actorId: string) => ({ getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({
      header: (n: string) => n === 'x-actor-id' ? actorId : undefined, query: { legalEntityId: entityId }, body: {}, originalUrl: '/api/v1/authority/approvals',
    }) }) } as never);
    await expect(guard.canActivate(ctx('deputy-1'))).resolves.toBe(true);
    await expect(guard.canActivate(ctx('stranger-1'))).rejects.toMatchObject({ status: 403 });

    const headAssignments = await roles.listAssignments(entityId, 'head-1');
    await roles.archiveAssignment(headAssignments[0].id, entityId, actor);
    expect((await roles.check(entityId, deputy, 'finance.approve')).allowed).toBe(false);
    await roles.createAssignment({ legalEntityId: entityId, roleId: headRole.id, actorId: 'head-1' }, actor);

    expect((await authority.revokeDelegation(active.id, entityId, actor)).status).toBe('revoked');
    expect((await roles.check(entityId, deputy, 'finance.approve')).allowed).toBe(false);
    await expect(authority.revokeDelegation(active.id, entityId, actor)).rejects.toMatchObject({ status: 404 });

    const expired = await authority.createDelegation({
      legalEntityId: entityId, delegatorActorId: 'head-1', delegateActorId: 'deputy-1',
      permissions: ['finance.approve'], reason: 'expired window coverage',
      startsAt: new Date(Date.now() - 7200000).toISOString(), endsAt: new Date(Date.now() - 3600000).toISOString(),
    }, actor);
    expect(expired.status).toBe('active');
    expect((await roles.check(entityId, deputy, 'finance.approve')).allowed).toBe(false);

    const audits = await pool.query(`SELECT action FROM audit_events WHERE entity_type='authority_delegation' ORDER BY created_at`);
    expect(audits.rows.map(r => r.action).sort()).toEqual(['authority_delegation.created', 'authority_delegation.created', 'authority_delegation.revoked']);
  }, 60000);

  it('separates requester from approver and escalates above every limit', async () => {
    const { authority, roles, userProfiles, pool } = await setup();
    for (const actorId of ['requester-1', 'approver-1', 'approver-small', 'owner-1']) {
      await userProfiles.create({ legalEntityId: entityId, actorId, displayNameAr: 'مستخدم', displayNameEn: 'User' }, actor);
    }
    const requesterRole = await roles.create({ legalEntityId: entityId, code: 'REQ2', nameAr: 'طالب', nameEn: 'Requester', permissions: ['finance.request'] }, actor);
    const approverRole = await roles.create({ legalEntityId: entityId, code: 'APP2', nameAr: 'معتمد', nameEn: 'Approver', permissions: ['finance.approve'] }, actor);
    const ownerRole = await roles.create({ legalEntityId: entityId, code: 'OWN2', nameAr: 'مالك', nameEn: 'Owner', permissions: ['roles.manage', 'finance.approve'] }, actor);
    const smallApproverRole = await roles.create({ legalEntityId: entityId, code: 'APP-SMALL', nameAr: 'معتمد محدود', nameEn: 'Small approver', permissions: ['finance.approve'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: requesterRole.id, actorId: 'requester-1' }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: approverRole.id, actorId: 'approver-1' }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: smallApproverRole.id, actorId: 'approver-small' }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: ownerRole.id, actorId: 'owner-1' }, actor);
    await authority.createLimit({ legalEntityId: entityId, roleId: requesterRole.id, operation: 'expense.approve', currency: 'EGP', maxAmount: 10000, period: 'per_day' }, actor);
    await authority.createLimit({ legalEntityId: entityId, roleId: approverRole.id, operation: 'expense.approve', currency: 'EGP', maxAmount: 50000 }, actor);
    await authority.createLimit({ legalEntityId: entityId, actorId: 'approver-small', operation: 'expense.approve', currency: 'EGP', maxAmount: 1000 }, actor);

    const requester = { id: 'requester-1', role: 'viewer' as const };
    const approver = { id: 'approver-1', role: 'viewer' as const };

    const first = await authority.requestApproval(requester, {
      legalEntityId: entityId, operation: 'expense.approve', entityType: 'expense', entityId: 'EXP-1', amount: 4000, currency: 'EGP',
    });
    expect(first).toMatchObject({ status: 'pending', requiredLevel: 'level_1', requestedBy: 'requester-1' });

    await expect(authority.decide(requester, first.id, { legalEntityId: entityId, decision: 'approve' }))
      .rejects.toMatchObject({ status: 409, response: { code: 'segregation_of_duties' } });
    await expect(authority.decide({ id: 'approver-small', role: 'viewer' }, first.id, { legalEntityId: entityId, decision: 'approve' }))
      .rejects.toMatchObject({ status: 403 });
    await expect(authority.decide(approver, first.id, { legalEntityId: entityId, decision: 'reject' })).rejects.toMatchObject({ status: 400 });

    const approved = await authority.decide(approver, first.id, { legalEntityId: entityId, decision: 'approve', reason: 'within budget' });
    expect(approved).toMatchObject({ status: 'approved', decidedBy: 'approver-1' });
    await expect(authority.decide(approver, first.id, { legalEntityId: entityId, decision: 'approve' })).rejects.toMatchObject({ status: 409 });

    const second = await authority.requestApproval(requester, {
      legalEntityId: entityId, operation: 'expense.approve', entityType: 'expense', entityId: 'EXP-2', amount: 7000, currency: 'EGP',
    });
    expect(second).toMatchObject({ status: 'pending', requiredLevel: 'level_2' });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'expense.approve', amount: 7000, currency: 'EGP' })))
      .toMatchObject({ allowed: false, usedAmount: 11000, level: 'level_2' });
    expect((await authority.evaluate(requester, { legalEntityId: entityId, operation: 'expense.approve', amount: 1000, currency: 'EGP' })))
      .toMatchObject({ allowed: false, level: 'level_2' });

    const escalated = await authority.requestApproval(requester, {
      legalEntityId: entityId, operation: 'expense.approve', entityType: 'expense', entityId: 'EXP-3', amount: 90000, currency: 'EGP',
    });
    expect(escalated).toMatchObject({ status: 'escalated', requiredLevel: 'level_3' });
    await expect(authority.decide(approver, escalated.id, { legalEntityId: entityId, decision: 'approve' }))
      .rejects.toMatchObject({ status: 403 });
    const cleared = await authority.decide({ id: 'owner-1', role: 'viewer' }, escalated.id, { legalEntityId: entityId, decision: 'approve', reason: 'owner override, budgeted capex' });
    expect(cleared).toMatchObject({ status: 'approved', decidedBy: 'owner-1' });

    await expect(pool.query(`UPDATE authority_approvals SET decided_by=requested_by, status='approved' WHERE id=$1`, [first.id]))
      .rejects.toThrow(/authority_approvals_separation/);

    const decisions = await pool.query(`SELECT action FROM audit_events WHERE entity_type='authority_approval' ORDER BY created_at`);
    expect(decisions.rows.map(r => r.action).sort()).toEqual([
      'authority_approval.approved', 'authority_approval.approved_escalated',
      'authority_approval.requested', 'authority_approval.requested', 'authority_approval.requested',
    ]);
  }, 60000);


  itRealDatabase('serialises parallel requests against a cumulative daily ceiling', async () => {
    const { authority, roles, userProfiles } = await setup();
    await userProfiles.create({ legalEntityId: entityId, actorId: 'race-1', displayNameAr: 'سباق', displayNameEn: 'Race' }, actor);
    const role = await roles.create({ legalEntityId: entityId, code: 'RACE', nameAr: 'سباق', nameEn: 'Race', permissions: ['finance.request'] }, actor);
    await roles.createAssignment({ legalEntityId: entityId, roleId: role.id, actorId: 'race-1' }, actor);
    await authority.createLimit({ legalEntityId: entityId, roleId: role.id, operation: 'payment.release', currency: 'EGP', maxAmount: 10000, period: 'per_day' }, actor);
    const requester = { id: 'race-1', role: 'viewer' as const };
    const request = () => authority.requestApproval(requester, {
      legalEntityId: entityId, operation: 'payment.release', entityType: 'payment', entityId: 'PAY-1', amount: 6000, currency: 'EGP',
    });
    const results = await Promise.allSettled([request(), request()]);
    const levels = results.map(result => result.status === 'fulfilled' ? result.value.requiredLevel : 'rejected').sort();
    // 6000 + 6000 crosses the 10000 daily ceiling, so exactly one request may stay level_1.
    expect(levels).toEqual(['level_1', 'level_2']);
  }, 60000);

});

describe('Project participants, lifecycle phases and dashboard (P1-05.2/05.4/05.5)', () => {
  it('adds participants with party roles, rejects a duplicate active role and keeps versions', async () => {
    const { db, projects, parties } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({
      code: 'PRJ-TEAM', nameAr: 'مشروع فريق', nameEn: 'Team Project', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    const party = await parties.createParty({
      legalEntityId: entityId, code: 'PTY-1', partyType: 'company', nameAr: 'شركة مقاولات', nameEn: 'Contractor Co', roles: ['contractor'],
    }, actor);
    const participant = await plan.createParticipant(project.id, {
      legalEntityId: entityId, partyId: party.id, role: 'contractor', startsOn: '2026-01-01',
    }, actor);
    expect(participant.partyNameEn).toBe('Contractor Co');
    expect(participant.status).toBe('active');
    await expect(plan.createParticipant(project.id, { legalEntityId: entityId, partyId: party.id, role: 'contractor' }, actor))
      .rejects.toMatchObject({ status: 409 });
    const ended = await plan.updateParticipant(participant.id, {
      legalEntityId: entityId, expectedVersion: 1, status: 'ended', endsOn: '2026-06-30',
    }, actor);
    expect(ended.version).toBe(2);
    expect(ended.status).toBe('ended');
    expect(ended.endsOn).toBe('2026-06-30');
    await expect(plan.updateParticipant(participant.id, { legalEntityId: entityId, expectedVersion: 1, notes: 'stale' }, actor))
      .rejects.toMatchObject({ status: 409 });
  }, 60000);

  it('runs phases in parallel groups and reports a dashboard from real data', async () => {
    const { db, projects } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({
      code: 'PRJ-PH', nameAr: 'مشروع مراحل', nameEn: 'Phase Project', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    const design = await plan.createPhase(project.id, {
      legalEntityId: entityId, code: 'DESIGN', nameAr: 'تصميم', nameEn: 'Design', sequence: 1,
      plannedStart: '2026-01-01', plannedEnd: '2026-02-28',
    }, actor);
    const permit = await plan.createPhase(project.id, {
      legalEntityId: entityId, code: 'PERMIT', nameAr: 'تراخيص', nameEn: 'Permits', sequence: 2, parallelGroup: 'G1',
    }, actor);
    await plan.createPhase(project.id, {
      legalEntityId: entityId, code: 'PROCURE', nameAr: 'مشتريات', nameEn: 'Procurement', sequence: 2, parallelGroup: 'G1',
    }, actor);
    await expect(plan.createPhase(project.id, { legalEntityId: entityId, code: 'DESIGN', nameAr: 'مكرر', nameEn: 'Dup' }, actor))
      .rejects.toMatchObject({ status: 409 });
    await plan.updatePhase(design.id, { legalEntityId: entityId, expectedVersion: 1, status: 'active' }, actor);
    await plan.updatePhase(design.id, { legalEntityId: entityId, expectedVersion: 2, status: 'completed' }, actor);
    await plan.updatePhase(permit.id, { legalEntityId: entityId, expectedVersion: 1, status: 'active' }, actor);
    const phases = await plan.listPhases(project.id, entityId);
    expect(phases.map((p) => p.code)).toEqual(['DESIGN', 'PERMIT', 'PROCURE']);
    const dashboard = await plan.dashboard(project.id, entityId);
    expect(dashboard.phases.total).toBe(3);
    expect(dashboard.phases.byStatus.completed).toBe(1);
    expect(dashboard.phases.byStatus.active).toBe(1);
    expect(dashboard.phases.parallelGroups).toBe(1);
    expect(dashboard.participants.total).toBe(0);
    expect(dashboard.projectId).toBe(project.id);
  }, 60000);
});

describe('Project plan integrity follow-up (dates, expiry, status policy)', () => {
  it('rejects reversed dates on update and in the database', async () => {
    const { db, projects, parties, pool } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({ code: 'PRJ-INT', nameAr: 'مشروع', nameEn: 'Integrity', legalEntityId: entityId, currency: 'EGP' }, actor);
    const party = await parties.createParty({ legalEntityId: entityId, code: 'PTY-INT', partyType: 'company', nameAr: 'طرف', nameEn: 'Party', roles: ['contractor'] }, actor);
    const participant = await plan.createParticipant(project.id, { legalEntityId: entityId, partyId: party.id, role: 'contractor', startsOn: '2026-01-01' }, actor);
    await expect(plan.updateParticipant(participant.id, { legalEntityId: entityId, expectedVersion: 1, endsOn: '2025-12-31' }, actor))
      .rejects.toMatchObject({ status: 400 });
    await expect(pool.query(`UPDATE project_participants SET ends_on='2025-12-31' WHERE id=$1`, [participant.id]))
      .rejects.toThrow(/project_participants_date_order/);

    const phase = await plan.createPhase(project.id, { legalEntityId: entityId, code: 'PH-INT', nameAr: 'مرحلة', nameEn: 'Phase' }, actor);
    await expect(plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 1, actualStart: '2026-03-01', actualEnd: '2026-02-01' }, actor))
      .rejects.toMatchObject({ status: 400 });
    await expect(plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 1, plannedStart: '2026-05-01', plannedEnd: '2026-04-01' }, actor))
      .rejects.toMatchObject({ status: 400 });
    await expect(pool.query(`UPDATE project_phases SET actual_start='2026-03-01', actual_end='2026-02-01' WHERE id=$1`, [phase.id]))
      .rejects.toThrow(/project_phases_actual_date_order/);
  }, 60000);

  it('keeps the phase status policy', async () => {
    const { db, projects } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({ code: 'PRJ-POL', nameAr: 'مشروع', nameEn: 'Policy', legalEntityId: entityId, currency: 'EGP' }, actor);
    const phase = await plan.createPhase(project.id, { legalEntityId: entityId, code: 'PH-POL', nameAr: 'مرحلة', nameEn: 'Phase' }, actor);
    await expect(plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 1, status: 'completed' }, actor))
      .rejects.toMatchObject({ status: 409, response: { code: 'invalid_status_transition', from: 'planned', to: 'completed' } });
    await plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 1, status: 'active' }, actor);
    await plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 2, status: 'blocked' }, actor);
    // A blocked phase resumes before it can complete; it cannot jump straight to completed.
    await expect(plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 3, status: 'completed' }, actor))
      .rejects.toMatchObject({ status: 409, response: { code: 'invalid_status_transition', from: 'blocked', to: 'completed' } });
    await plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 3, status: 'active' }, actor);
    const completed = await plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 4, status: 'completed' }, actor);
    expect(completed.status).toBe('completed');
    await expect(plan.updatePhase(phase.id, { legalEntityId: entityId, expectedVersion: 5, status: 'planned' }, actor))
      .rejects.toMatchObject({ status: 409, response: { code: 'invalid_status_transition', from: 'completed', to: 'planned' } });
  }, 60000);

  it('reports expired participants as ended on read without writing, and counts only current ones', async () => {
    const { db, projects, parties } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({ code: 'PRJ-EXP', nameAr: 'مشروع', nameEn: 'Expiry', legalEntityId: entityId, currency: 'EGP' }, actor);
    const currentParty = await parties.createParty({ legalEntityId: entityId, code: 'PTY-CUR', partyType: 'company', nameAr: 'حالي', nameEn: 'Current', roles: ['client'] }, actor);
    const pastParty = await parties.createParty({ legalEntityId: entityId, code: 'PTY-PAST', partyType: 'company', nameAr: 'منتهي', nameEn: 'Past', roles: ['contractor'] }, actor);
    const current = await plan.createParticipant(project.id, { legalEntityId: entityId, partyId: currentParty.id, role: 'client', endsOn: cairoToday() }, actor);
    const past = await plan.createParticipant(project.id, { legalEntityId: entityId, partyId: pastParty.id, role: 'contractor', endsOn: daysAgo(1) }, actor);
    const listed = await plan.listParticipants(project.id, entityId);
    expect(listed.find((p) => p.id === current.id)?.status).toBe('active');
    expect(listed.find((p) => p.id === past.id)?.status).toBe('ended');
    const dashboard = await plan.dashboard(project.id, entityId);
    expect(dashboard.participants.total).toBe(1);
    expect(dashboard.participants.byRole.client).toBe(1);
    expect(dashboard.participants.byRole.contractor).toBeUndefined();
    // Reads never write: the expired row is still 'active' in the database until the sweep runs.
    const raw = await db.query<{ status: string }>('SELECT status FROM project_participants WHERE id=$1::uuid', [past.id]);
    expect(raw.rows[0].status).toBe('active');
  }, 60000);

  it('keeps a stored calendar date unchanged for projects and participants', async () => {
    const { db, projects, parties } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({
      code: 'PRJ-DATE', nameAr: 'مشروع', nameEn: 'Dates', legalEntityId: entityId, currency: 'EGP',
      startDate: '2026-01-01', plannedEndDate: '2026-03-31',
    }, actor);
    expect(project.startDate).toBe('2026-01-01');
    expect(project.plannedEndDate).toBe('2026-03-31');
    const party = await parties.createParty({ legalEntityId: entityId, code: 'PTY-DATE', partyType: 'company', nameAr: 'طرف', nameEn: 'Party', roles: ['contractor'] }, actor);
    const participant = await plan.createParticipant(project.id, {
      legalEntityId: entityId, partyId: party.id, role: 'contractor', startsOn: '2026-01-01', endsOn: '2026-03-31',
    }, actor);
    expect(participant.startsOn).toBe('2026-01-01');
    expect(participant.endsOn).toBe('2026-03-31');
    const listed = await plan.listParticipants(project.id, entityId);
    expect(listed[0].startsOn).toBe('2026-01-01');
    const phase = await plan.createPhase(project.id, { legalEntityId: entityId, code: 'PH-DATE', nameAr: 'مرحلة', nameEn: 'Phase', plannedStart: '2026-01-01', plannedEnd: '2026-03-31' }, actor);
    expect(phase.plannedStart).toBe('2026-01-01');
    expect(phase.plannedEnd).toBe('2026-03-31');
  }, 60000);

  it('rejects reactivating a participant whose end date has passed', async () => {
    const { db, projects, parties } = await setup();
    const plan = new ProjectPlanService(db);
    const project = await projects.createProject({ code: 'PRJ-REACT', nameAr: 'مشروع', nameEn: 'Reactivate', legalEntityId: entityId, currency: 'EGP' }, actor);
    const party = await parties.createParty({ legalEntityId: entityId, code: 'PTY-REACT', partyType: 'company', nameAr: 'طرف', nameEn: 'Party', roles: ['contractor'] }, actor);
    const participant = await plan.createParticipant(project.id, {
      legalEntityId: entityId, partyId: party.id, role: 'contractor', startsOn: daysAgo(30), endsOn: daysAgo(1),
    }, actor);
    await expect(plan.updateParticipant(participant.id, { legalEntityId: entityId, expectedVersion: 1, status: 'active' }, actor))
      .rejects.toMatchObject({ status: 400 });
  }, 60000);

  itRealDatabase('expires participants inside one legal entity only, with a version bump and one audit per project', async () => {
    const { db, projects, parties, pool } = await setup();
    const plan = new ProjectPlanService(db);
    const projectA = await projects.createProject({ code: 'PRJ-EXA', nameAr: 'مشروع أ', nameEn: 'Project A', legalEntityId: entityId, currency: 'EGP' }, actor);
    const partyA = await parties.createParty({ legalEntityId: entityId, code: 'PTY-EXA', partyType: 'company', nameAr: 'طرف أ', nameEn: 'Party A', roles: ['contractor'] }, actor);
    const projectB = await projects.createProject({ code: 'PRJ-EXB', nameAr: 'مشروع ب', nameEn: 'Project B', legalEntityId: otherEntityId, currency: 'EGP' }, actor);
    const partyB = await parties.createParty({ legalEntityId: otherEntityId, code: 'PTY-EXB', partyType: 'company', nameAr: 'طرف ب', nameEn: 'Party B', roles: ['contractor'] }, actor);
    const expiredA = await plan.createParticipant(projectA.id, { legalEntityId: entityId, partyId: partyA.id, role: 'contractor', startsOn: daysAgo(60), endsOn: daysAgo(1) }, actor);
    const expiredB = await plan.createParticipant(projectB.id, { legalEntityId: otherEntityId, partyId: partyB.id, role: 'contractor', startsOn: daysAgo(60), endsOn: daysAgo(1) }, actor);

    expect(await plan.expireParticipants({ entity: entityId })).toBe(1);
    const a = await pool.query<{ status: string; version: number }>('SELECT status,version FROM project_participants WHERE id=$1::uuid', [expiredA.id]);
    expect(a.rows[0].status).toBe('ended');
    expect(Number(a.rows[0].version)).toBe(2);
    const b = await pool.query<{ status: string }>('SELECT status FROM project_participants WHERE id=$1::uuid', [expiredB.id]);
    expect(b.rows[0].status).toBe('active');

    await expect(plan.updateParticipant(expiredA.id, { legalEntityId: entityId, expectedVersion: 1, notes: 'stale' }, actor))
      .rejects.toMatchObject({ status: 409 });

    const audit = await pool.query<{ actor_id: string; actor_role: string; entity_id: string }>(
      `SELECT actor_id,actor_role,entity_id FROM audit_events WHERE action='project_participant.expired'`);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].actor_id).toBe('system:expiry');
    expect(audit.rows[0].entity_id).toBe(projectA.id);

    // A scoped sweep by project touches only that project.
    expect(await plan.expireParticipants({ projectId: projectB.id })).toBe(1);
    const b2 = await pool.query<{ status: string }>('SELECT status FROM project_participants WHERE id=$1::uuid', [expiredB.id]);
    expect(b2.rows[0].status).toBe('ended');
  }, 60000);

});

describe('Document access, temporary links and upload policy (P1-06.3 + P1-06.4)', () => {
  const sha = 'a'.repeat(64);
  it('enforces the entity upload policy on new versions and derives a retention date', async () => {
    const { db, documents, documentAccess } = await setup();
    const document = await documents.create({
      legalEntityId: entityId, documentType: 'contract', titleAr: 'عقد', titleEn: 'Contract', referenceCode: 'DOC-1',
    }, actor);
    await documentAccess.upsertPolicy({
      legalEntityId: entityId, maxSizeBytes: 1024, allowedMimeTypes: ['application/pdf'], retentionDays: 30,
    }, actor);
    await expect(documents.createVersion(document.id, {
      legalEntityId: entityId, fileName: 'big.pdf', mimeType: 'application/pdf', sizeBytes: 2048, sha256: sha,
    }, actor)).rejects.toMatchObject({ status: 400 });
    await expect(documents.createVersion(document.id, {
      legalEntityId: entityId, fileName: 'photo.png', mimeType: 'image/png', sizeBytes: 512, sha256: sha,
    }, actor)).rejects.toMatchObject({ status: 400 });
    const version = await documents.createVersion(document.id, {
      legalEntityId: entityId, fileName: 'contract.pdf', mimeType: 'application/pdf', sizeBytes: 512, sha256: sha,
    }, actor);
    expect(version.versionNumber).toBe(1);
    const policy = await documentAccess.getPolicy(entityId);
    expect(policy?.allowedMimeTypes).toEqual(['application/pdf']);
    expect(policy?.retentionDays).toBe(30);
    const stored = await db.query<{ retention_until: string | null }>('SELECT retention_until FROM documents WHERE id=$1::uuid', [document.id]);
    const expected = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    expect(new Date(String(stored.rows[0].retention_until)).toISOString().slice(0, 10)).toBe(expected);
  }, 60000);

  it('shares a document, rejects a duplicate share, revokes it, and redeems a temporary link once', async () => {
    const { db, documents, documentAccess, userProfiles } = await setup();
    await userProfiles.create({ legalEntityId: entityId, actorId: 'manager-1', displayNameAr: 'مدير', displayNameEn: 'Manager' }, actor);
    await userProfiles.create({ legalEntityId: entityId, actorId: 'viewer-9', displayNameAr: 'مطالع', displayNameEn: 'Viewer' }, actor);
    const document = await documents.create({
      legalEntityId: entityId, documentType: 'drawing', titleAr: 'مخطط', titleEn: 'Drawing', referenceCode: 'DOC-2',
    }, actor);
    await expect(documentAccess.createShare(document.id, {
      legalEntityId: entityId, granteeType: 'actor', granteeId: 'ghost-7', permission: 'view',
    }, actor)).rejects.toMatchObject({ status: 400 });
    const share = await documentAccess.createShare(document.id, {
      legalEntityId: entityId, granteeType: 'actor', granteeId: 'viewer-9', permission: 'view',
    }, actor);
    expect(share.status).toBe('active');
    await expect(documentAccess.createShare(document.id, {
      legalEntityId: entityId, granteeType: 'actor', granteeId: 'viewer-9', permission: 'view',
    }, actor)).rejects.toMatchObject({ status: 409 });
    const revoked = await documentAccess.revokeShare(share.id, entityId, actor);
    expect(revoked.status).toBe('revoked');
    const link = await documentAccess.createLink(document.id, {
      legalEntityId: entityId, expiresAt: new Date(Date.now() + 3600000).toISOString(), maxUses: 1,
    }, actor);
    expect(typeof link.token).toBe('string');
    expect(link.token.length).toBeGreaterThan(20);
    const first = await documentAccess.redeemLink(link.token, actor);
    expect(first.documentId).toBe(document.id);
    expect(first.uses).toBe(1);
    await expect(documentAccess.redeemLink(link.token, actor)).rejects.toMatchObject({ status: 403 });
    await expect(documentAccess.redeemLink('0'.repeat(48), actor)).rejects.toMatchObject({ status: 404 });
  }, 60000);
});

describe('Workflow definitions and approval transitions (P1-07.1 + P1-07.2)', () => {
  const requester = { id: 'requester-1', role: 'project_manager' as const };
  const stepOne = { id: 'approver-1', role: 'finance_manager' as const };

  it('runs a two-step route, refuses self approval, and requires a reason to reject', async () => {
    const { db, approvals } = await setup();
    const definition = await approvals.createDefinition({
      legalEntityId: entityId, code: 'PO-APPROVAL', nameAr: 'اعتماد أمر شراء', nameEn: 'Purchase order approval',
      documentType: 'purchase_order',
      steps: [
        { sequence: 1, nameAr: 'مراجعة مالية', nameEn: 'Finance review', assigneeType: 'actor', assigneeId: 'approver-1', maxAmount: 50000 },
        { sequence: 2, nameAr: 'اعتماد مدير', nameEn: 'Manager approval', assigneeType: 'actor', assigneeId: 'approver-2' },
      ],
    }, actor);
    expect(definition.steps).toHaveLength(2);
    const started = await approvals.start({ legalEntityId: entityId, workflowId: definition.id, amount: 12000, currency: 'egp' }, requester);
    expect(started.status).toBe('running');
    expect(started.currentSequence).toBe(1);
    await expect(approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, requester))
      .rejects.toMatchObject({ status: 403 });
    await expect(approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, { id: 'stranger', role: 'viewer' }))
      .rejects.toMatchObject({ status: 403 });
    await expect(approvals.decide(started.id, { legalEntityId: entityId, action: 'reject' }, stepOne))
      .rejects.toMatchObject({ status: 400 });
    const afterFirst = await approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, stepOne);
    expect(afterFirst.currentSequence).toBe(2);
    expect(afterFirst.status).toBe('running');
    const final = await approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, { id: 'approver-2', role: 'finance_manager' });
    expect(final.status).toBe('approved');
    expect(final.history.map((h) => h.action)).toEqual(['start', 'approve', 'approve']);
    await expect(approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, { id: 'approver-2', role: 'finance_manager' }))
      .rejects.toMatchObject({ status: 409 });
  }, 60000);

  it('returns a request to the first step with the reason recorded', async () => {
    const { db, approvals } = await setup();
    const definition = await approvals.createDefinition({
      legalEntityId: entityId, code: 'EXP-APPROVAL', nameAr: 'اعتماد مصروف', nameEn: 'Expense approval',
      documentType: 'expense',
      steps: [
        { sequence: 1, nameAr: 'مراجعة', nameEn: 'Review', assigneeType: 'actor', assigneeId: 'approver-3' },
        { sequence: 2, nameAr: 'اعتماد', nameEn: 'Approve', assigneeType: 'actor', assigneeId: 'approver-4' },
      ],
    }, actor);
    const started = await approvals.start({ legalEntityId: entityId, workflowId: definition.id, amount: 900, currency: 'EGP' }, requester);
    await approvals.decide(started.id, { legalEntityId: entityId, action: 'approve' }, { id: 'approver-3', role: 'viewer' });
    const returned = await approvals.decide(started.id, { legalEntityId: entityId, action: 'return', reason: 'missing invoice copy' }, { id: 'approver-4', role: 'viewer' });
    expect(returned.status).toBe('returned');
    expect(returned.currentSequence).toBe(1);
    expect(returned.history.at(-1)?.reason).toBe('missing invoice copy');
    await expect(approvals.createDefinition({
      legalEntityId: entityId, code: 'BAD-RANGE', nameAr: 'نطاق خطأ', nameEn: 'Bad range', documentType: 'expense',
      steps: [{ sequence: 1, nameAr: 'خطوة', nameEn: 'Step', assigneeType: 'actor', assigneeId: 'x', minAmount: 500, maxAmount: 100 }],
    }, actor)).rejects.toMatchObject({ status: 400 });
    // A route with a gap would let an approval skip steps, so it is refused.
    await expect(approvals.createDefinition({
      legalEntityId: entityId, code: 'GAPPED', nameAr: 'مسار متقطع', nameEn: 'Gapped route', documentType: 'expense',
      steps: [
        { sequence: 1, nameAr: 'أولى', nameEn: 'First', assigneeType: 'actor', assigneeId: 'x' },
        { sequence: 5, nameAr: 'خامسة', nameEn: 'Fifth', assigneeType: 'actor', assigneeId: 'y' },
      ],
    }, actor)).rejects.toMatchObject({ status: 400 });
    // A step with an amount band cannot decide a request that carries no amount.
    const banded = await approvals.createDefinition({
      legalEntityId: entityId, code: 'BANDED', nameAr: 'نطاق مبلغ', nameEn: 'Banded route', documentType: 'expense',
      steps: [{ sequence: 1, nameAr: 'مراجعة', nameEn: 'Review', assigneeType: 'actor', assigneeId: 'approver-5', maxAmount: 1000 }],
    }, actor);
    const noAmount = await approvals.start({ legalEntityId: entityId, workflowId: banded.id }, requester);
    await expect(approvals.decide(noAmount.id, { legalEntityId: entityId, action: 'approve' }, { id: 'approver-5', role: 'viewer' }))
      .rejects.toMatchObject({ status: 400 });
  }, 60000);
});

describe('Sensitive operation confirmation and API contract helpers (P1-08.2 + P1-08B.4)', () => {
  const guardFor = (db: unknown) => new ConfirmationGuard({ getAllAndOverride: () => 'archive' } as never, db as never);
  const ctxFor = (headers: Record<string, string>, actorId = 'manager-1') => ({ getHandler: () => ({}), getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({
      header: (name: string) => (name === 'x-actor-id' ? actorId : headers[name]),
      query: {}, body: { legalEntityId: entityId }, params: { id: 'project-1' }, originalUrl: '/api/v1/projects/project-1/archive',
      actor: { id: actorId, role: 'project_manager' },
    }) }) } as never);

  it('refuses an unconfirmed sensitive action and records the confirmation once', async () => {
    process.env.NODE_ENV = 'test';
    const { db } = await setup();
    const guard = guardFor(db);
    await expect(guard.canActivate(ctxFor({}))).rejects.toMatchObject({ status: 428 });
    await expect(guard.canActivate(ctxFor({ 'x-confirm-action': 'delete' }))).rejects.toMatchObject({ status: 428 });
    await expect(guard.canActivate(ctxFor({ 'x-confirm-action': 'archive', 'x-confirm-target': 'project-1' })))
      .rejects.toMatchObject({ status: 428 });
    await expect(guard.canActivate(ctxFor({ 'x-confirm-action': 'archive', 'x-confirm-target': 'project-9', 'x-idempotency-key': 'wrong-target-key' })))
      .rejects.toMatchObject({ status: 428 });
    const headers = { 'x-confirm-action': 'archive', 'x-confirm-target': 'project-1', 'x-idempotency-key': 'archive-project-1' };
    await expect(guard.canActivate(ctxFor(headers))).resolves.toBe(true);
    await expect(guard.canActivate(ctxFor(headers))).rejects.toMatchObject({ status: 409 });
    await expect(guard.canActivate(ctxFor(headers, 'other-actor'))).resolves.toBe(true);
    const rows = await db.query<{ actor_id: string; action: string; target: string }>(
      'SELECT actor_id,action,target FROM operation_confirmations ORDER BY actor_id', []);
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[0].target).toBe('project-1');

  }, 60000);

  it('masks unexpected errors and keeps a stable code in the error body', async () => {
    const captured: { status?: number; body?: Record<string, unknown> } = {};
    const host = { switchToHttp: () => ({
      getResponse: () => ({ status(code: number) { captured.status = code; return { json(body: unknown) { captured.body = body as Record<string, unknown>; } }; } }),
      getRequest: () => ({ originalUrl: '/api/v1/projects/x?token=secret', url: '/api/v1/projects/x' }),
    }) } as never;
    new ApiErrorFilter().catch(new HttpException({ code: 'confirmation_required', message: 'confirm first' }, 428), host);
    expect(captured.status).toBe(428);
    expect(captured.body?.code).toBe('confirmation_required');
    expect(captured.body?.path).toBe('/api/v1/projects/x');
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    new ApiErrorFilter().catch(new Error('duplicate key value violates unique constraint "projects_code_key"'), host);
    process.env.NODE_ENV = previousEnv;
    expect(captured.status).toBe(500);
    expect(captured.body?.code).toBe('internal_error');
    expect(String(captured.body?.message)).not.toContain('projects_code_key');
  });

  it('caps pagination and reports whether rows exist', () => {
    expect(pageParams(undefined)).toEqual({ limit: 50, offset: 0 });
    expect(pageParams({ limit: '5000' }, { maxLimit: 200 })).toEqual({ limit: 200, offset: 0 });
    expect(pageParams({ limit: '0' })).toEqual({ limit: 50, offset: 0 });
    expect(pageParams({ limit: '25', offset: '50' })).toEqual({ limit: 25, offset: 50 });
    expect(pageMeta(120, { limit: 25, offset: 50 })).toEqual({ total: 120, limit: 25, offset: 50, hasMore: true });
    expect(pageMeta(60, { limit: 25, offset: 50 })).toEqual({ total: 60, limit: 25, offset: 50, hasMore: false });
  });
});

describe('Phase 1 acceptance: one vertical flow end to end (P1-09.1 + P1-09.2)', () => {
  it('takes a project from creation to an approved contract with audit evidence', async () => {
    process.env.NODE_ENV = 'test';
    const { db, projects, parties, documents, documentAccess, approvals } = await setup();
    const plan = new ProjectPlanService(db);
    const manager = { id: 'acceptance-manager', role: 'project_manager' as const };
    const approver = { id: 'acceptance-approver', role: 'finance_manager' as const };

    const project = await projects.createProject({
      code: 'ACC-1', nameAr: 'مشروع قبول', nameEn: 'Acceptance project', legalEntityId: entityId, currency: 'EGP',
    }, manager);
    const party = await parties.createParty({
      legalEntityId: entityId, code: 'ACC-PTY', partyType: 'company', nameAr: 'مقاول القبول', nameEn: 'Acceptance contractor', roles: ['contractor'],
    }, manager);
    const participant = await plan.createParticipant(project.id, { legalEntityId: entityId, partyId: party.id, role: 'contractor', startsOn: '2026-01-01' }, manager);
    expect(participant.status).toBe('active');
    expect((await plan.listParticipants(project.id, entityId))).toHaveLength(1);
    const phase = await plan.createPhase(project.id, { legalEntityId: entityId, code: 'ACC-P1', nameAr: 'تنفيذ', nameEn: 'Execution', sequence: 1 }, manager);
    expect(phase.sequence).toBe(1);

    const document = await documents.create({
      legalEntityId: entityId, projectId: project.id, documentType: 'contract', titleAr: 'عقد القبول', titleEn: 'Acceptance contract', referenceCode: 'ACC-DOC-1',
    }, manager);
    const version = await documents.createVersion(document.id, {
      legalEntityId: entityId, fileName: 'contract.pdf', mimeType: 'application/pdf', sizeBytes: 2048, sha256: 'b'.repeat(64),
    }, manager);
    expect(version.versionNumber).toBe(1);
    const share = await documentAccess.createShare(document.id, { legalEntityId: entityId, granteeType: 'party', granteeId: party.id, permission: 'view' }, manager);
    expect(share.permission).toBe('view');

    const route = await approvals.createDefinition({
      legalEntityId: entityId, code: 'ACC-APPROVAL', nameAr: 'اعتماد القبول', nameEn: 'Acceptance approval', documentType: 'contract',
      steps: [{ sequence: 1, nameAr: 'اعتماد', nameEn: 'Approve', assigneeType: 'actor', assigneeId: approver.id, maxAmount: 100000 }],
    }, manager);
    const instance = await approvals.start({
      legalEntityId: entityId, workflowId: route.id, documentId: document.id, amount: 50000, currency: 'EGP',
    }, manager);
    const decided = await approvals.decide(instance.id, { legalEntityId: entityId, action: 'approve' }, approver);
    expect(decided.status).toBe('approved');

    const audit = await db.query<{ action: string }>(
      'SELECT action FROM audit_events WHERE legal_entity_id=$1::uuid ORDER BY created_at', [entityId]);
    const actions = audit.rows.map((r) => r.action);
    for (const expected of ['project.created', 'party.created', 'project_participant.created', 'project_phase.created',
      'document.created', 'document_version.created', 'document_share.created', 'workflow.created', 'workflow.started', 'workflow.approve']) {
      expect(actions).toContain(expected);
    }
  }, 90000);

  it('seeds a deterministic synthetic dataset idempotently', async () => {
    const { db } = await setup();
    const first = await seedSynthetic(db);
    const second = await seedSynthetic(db);
    expect(second.legalEntityId).toBe(first.legalEntityId);
    expect(second.projectIds).toEqual(first.projectIds);
    expect(second.partyIds).toEqual(first.partyIds);
    expect(second.documentId).toBe(first.documentId);
    expect(second.instanceId).toBe(first.instanceId);
    const counts = await db.query<{ projects: string; parties: string; phases: string }>(
      `SELECT
         (SELECT COUNT(*) FROM projects WHERE code LIKE 'SYN-%') AS projects,
         (SELECT COUNT(*) FROM parties WHERE code LIKE 'SYN-%') AS parties,
         (SELECT COUNT(*) FROM project_phases WHERE code LIKE 'SYN-%') AS phases`, []);
    expect(Number(counts.rows[0].projects)).toBe(2);
    expect(Number(counts.rows[0].parties)).toBe(2);
    expect(Number(counts.rows[0].phases)).toBe(3);
  }, 90000);
});
