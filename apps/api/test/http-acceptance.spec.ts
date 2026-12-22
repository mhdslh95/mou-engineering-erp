import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DatabaseService } from '../src/database/database.service';
import { ProjectsModule } from '../src/projects/projects.module';
import { DatabaseModule } from '../src/database/database.module';
import { ActorHeadersGuard, PermissionGuard } from '../src/common/actor';
import { ConfirmationGuard, ConfirmationInterceptor } from '../src/common/confirmation';
import { ApiErrorFilter } from '../src/common/api-contract';
import { createTestPool, wrapPool } from './support/test-db';

const entityId = '11111111-1111-4111-8111-111111111111';

/**
 * HTTP-level acceptance (P1-09.1): the same flow the service-level test walks, but through the real
 * stack — routing, global prefix, validation pipe, permission guard, confirmation guard and the
 * error filter. It proves the shipped API contract, not only the domain services.
 */
describe('HTTP acceptance over the routing and guard stack', () => {
  let app: INestApplication;
  let pool: Awaited<ReturnType<typeof createTestPool>>;

  beforeAll(async () => {
    pool = await createTestPool();
    await pool.query(
      `INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency) VALUES($1,'HTTP','شركة','Http entity','EG','EGP')`,
      [entityId]);
    await pool.query(
      `INSERT INTO user_profiles(id,legal_entity_id,actor_id,display_name_ar,display_name_en,status,created_by,updated_by)
       VALUES('00000000-0000-4000-8000-000000000301'::uuid,$1,'manager-1','مدير','Manager','active','test','test')`, [entityId]);
    await pool.query(
      `INSERT INTO roles(id,legal_entity_id,code,name_ar,name_en,status,created_by,updated_by)
       VALUES('00000000-0000-4000-8000-000000000302'::uuid,$1,'PROJECTS','مشاريع','Projects','active','test','test')`, [entityId]);
    await pool.query(`INSERT INTO role_permissions(role_id,permission_key) VALUES('00000000-0000-4000-8000-000000000302'::uuid,'projects.read')`);
    await pool.query(`INSERT INTO role_permissions(role_id,permission_key) VALUES('00000000-0000-4000-8000-000000000302'::uuid,'projects.write')`);
    await pool.query(
      `INSERT INTO role_assignments(id,legal_entity_id,role_id,actor_id,status,created_by)
       VALUES('00000000-0000-4000-8000-000000000303'::uuid,$1,'00000000-0000-4000-8000-000000000302'::uuid,'manager-1','active','test')`, [entityId]);

    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, ProjectsModule],
      providers: [
        { provide: APP_GUARD, useClass: ActorHeadersGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
        { provide: APP_GUARD, useClass: ConfirmationGuard },
        { provide: APP_INTERCEPTOR, useClass: ConfirmationInterceptor },
        { provide: APP_FILTER, useClass: ApiErrorFilter },
      ],
    })
      .overrideProvider(DatabaseService).useValue(wrapPool(pool))
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => { await app?.close(); });

  it('takes a project from creation to a confirmed archive over HTTP and refuses every bad path', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/v1/projects')
      .set('x-actor-id', 'manager-1')
      .send({ code: 'HTTP-1', nameAr: 'مشروع اختبار', nameEn: 'Http project', legalEntityId: entityId, currency: 'EGP' })
      .expect(201);
    const projectId = created.body.id as string;
    expect(created.body.version).toBe(1);

    // 428 before the handler: no confirmation headers at all.
    const unconfirmed = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'manager-1')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(428);
    expect(unconfirmed.body.code).toBe('confirmation_required');

    // 428: the target must be the object the request acts on.
    const wrongTarget = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'manager-1')
      .set('x-confirm-action', 'archive')
      .set('x-confirm-target', entityId)
      .set('x-idempotency-key', 'key-target-1')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(428);
    expect(wrongTarget.body.code).toBe('confirmation_required');

    // 403: a valid confirmation does not replace a permission.
    const forbidden = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'outsider')
      .set('x-confirm-action', 'archive')
      .set('x-confirm-target', projectId)
      .set('x-idempotency-key', 'key-outsider-1')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(403);
    expect(forbidden.body.code).toBe('forbidden');

    // 400: DTO validation runs through the global pipe.
    const invalid = await request(server)
      .post('/api/v1/projects')
      .set('x-actor-id', 'manager-1')
      .send({ code: 'X', nameAr: 'م', nameEn: 'x', legalEntityId: 'not-a-uuid', currency: 'EGP' })
      .expect(400);
    expect(invalid.body.code).toBe('bad_request');

    // 200: the confirmed archive executes once.
    const archived = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'manager-1')
      .set('x-confirm-action', 'archive')
      .set('x-confirm-target', projectId)
      .set('x-idempotency-key', 'key-archive-1')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(201);
    expect(archived.body.status).toBe('archived');
    expect(archived.body.version).toBe(2);

    // 409: replaying the same key is refused, so the action cannot run twice.
    const replay = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'manager-1')
      .set('x-confirm-action', 'archive')
      .set('x-confirm-target', projectId)
      .set('x-idempotency-key', 'key-archive-1')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(409);
    expect(replay.body.code).toBe('confirmation_replayed');

    // 409: a stale version is a version conflict, never a silent overwrite.
    const stale = await request(server)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set('x-actor-id', 'manager-1')
      .set('x-confirm-action', 'archive')
      .set('x-confirm-target', projectId)
      .set('x-idempotency-key', 'key-archive-2')
      .send({ legalEntityId: entityId, expectedVersion: 1 })
      .expect(409);
    expect(stale.body.code).toBe('conflict');

    // The audit trail the HTTP path leaves behind.
    const audit = await pool.query<{ action: string }>('SELECT action FROM audit_events WHERE entity_id=$1', [projectId]);
    expect(audit.rows.map((row) => row.action)).toEqual(expect.arrayContaining(['project.created', 'project.updated']));

    // The error body keeps one shape and never leaks internals.
    expect(unconfirmed.body).toMatchObject({ code: 'confirmation_required', path: `/api/v1/projects/${projectId}/archive` });
    expect(typeof unconfirmed.body.at).toBe('string');
  }, 60000);
});
