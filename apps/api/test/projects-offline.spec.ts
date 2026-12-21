import { readFileSync } from 'fs';
import { join } from 'path';
import { newDb } from 'pg-mem';
import { DatabaseService, Queryable } from '../src/database/database.service';
import { ProjectsRepository } from '../src/projects/projects.repository';
import { ProjectsService } from '../src/projects/projects.service';
import { OfflineService } from '../src/offline/offline.service';
import { WriteAccessGuard } from '../src/common/actor';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SyncOfflineOperationsDto } from '../src/offline/offline.dto';

const actor = { id: 'manager-1', role: 'project_manager' as const };
const entityId = '11111111-1111-4111-8111-111111111111';

async function setup() {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  const sql = readFileSync(join(__dirname, '../../../database/migrations/0001_projects_sites_offline.sql'), 'utf8');
  await pool.query(sql);
  await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency)
    VALUES($1,'DEMO','شركة','Demo','EG','EGP')`, [entityId]);
  const db = {
    configured: true,
    query: async (text: string, params: unknown[] = []) => {
      const r = await pool.query(text, params as never[]);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 };
    },
    transaction: async <T>(work: (client: Queryable) => Promise<T>) => work(db as Queryable),
  } as unknown as DatabaseService;
  const repo = new ProjectsRepository(db);
  const projects = new ProjectsService(repo, db);
  const offline = new OfflineService(db, projects);
  return { db, projects, offline };
}

describe('Projects & Sites vertical with Offline foundation', () => {
  it('creates, reads, updates with version, and creates a site', async () => {
    const { projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-100', nameAr: 'برج سكني', nameEn: 'Residential Tower',
      legalEntityId: entityId, currency: 'EGP', status: 'active',
    }, actor);
    expect(project.version).toBe(1);
    const updated = await projects.updateProject(project.id, { expectedVersion: 1, managerName: 'Ahmed' }, actor);
    expect(updated.version).toBe(2);
    expect(updated.managerName).toBe('Ahmed');
    const site = await projects.createSite({
      projectId: project.id, code: 'S1', nameAr: 'الموقع أ', nameEn: 'Site A', status: 'active',
    }, actor);
    expect((await projects.listSites(project.id))[0].id).toBe(site.id);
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
    expect(await projects.listProjects('PRJ-OFF')).toHaveLength(1);
  });

  it('records and resolves version conflicts without silent overwrite', async () => {
    const { offline, projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-C', nameAr: 'مشروع تعارض', nameEn: 'Conflict Project', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    await projects.updateProject(project.id, { expectedVersion: 1, managerName: 'Server Manager' }, actor);
    const [result] = await offline.sync([{
      operationId: '77777777-7777-4777-8777-777777777777', idempotencyKey: 'device-2:op-9',
      type: 'project.update', baseVersion: 1,
      payload: { id: project.id, managerName: 'Offline Manager' },
      clientCreatedAt: new Date().toISOString(),
    }], actor);
    expect(result.status).toBe('conflict');
    expect((await projects.getProject(project.id)).managerName).toBe('Server Manager');
    const conflicts = await offline.listConflicts();
    expect(conflicts).toHaveLength(1);
    await offline.resolveConflict(conflicts[0].id, 'apply_client', actor);
    expect((await projects.getProject(project.id)).managerName).toBe('Offline Manager');
  });

  it('blocks viewer writes at the server guard', () => {
    const guard = new WriteAccessGuard();
    const ctx = { switchToHttp: () => ({ getRequest: () => ({ header: (n: string) => n === 'x-actor-role' ? 'viewer' : 'v1' }) }) } as never;
    expect(() => guard.canActivate(ctx)).toThrow('Viewer role cannot modify');
  });

  it('validates offline DTO type and batch size', async () => {
    const invalid = plainToInstance(SyncOfflineOperationsDto, { operations: [{
      operationId: '88888888-8888-4888-8888-888888888888', idempotencyKey: 'bad-type',
      type: 'project.delete', payload: {}, clientCreatedAt: new Date().toISOString(),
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
    expect(await projects.listProjects('GOOD')).toHaveLength(1);
    const replay = await offline.sync([{
      operationId: '99999999-9999-4999-8999-999999999991', idempotencyKey: 'batch-bad',
      type: 'project.create', payload: {}, clientCreatedAt: new Date().toISOString(),
    }], actor);
    expect(replay[0].status).toBe('failed');
  });

  it('returns stored conflict status on replay instead of duplicate', async () => {
    const { offline, projects } = await setup();
    const project = await projects.createProject({
      code: 'PRJ-REPLAY', nameAr: 'إعادة', nameEn: 'Replay', legalEntityId: entityId, currency: 'EGP',
    }, actor);
    await projects.updateProject(project.id, { expectedVersion: 1, managerName: 'Server' }, actor);
    const operation = {
      operationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', idempotencyKey: 'conflict-replay',
      type: 'project.update' as const, baseVersion: 1,
      payload: { id: project.id, managerName: 'Client' },
      clientCreatedAt: new Date().toISOString(),
    };
    expect((await offline.sync([operation], actor))[0].status).toBe('conflict');
    expect((await offline.sync([operation], actor))[0].status).toBe('conflict');
  });
});
