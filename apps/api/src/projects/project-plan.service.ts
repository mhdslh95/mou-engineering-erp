import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import type { CreateParticipantDto, CreatePhaseDto, UpdateParticipantDto, UpdatePhaseDto } from './project-plan.dto';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
const dateOnly = (v: unknown) => (v == null ? null : iso(v).slice(0, 10));

export interface ProjectParticipant {
  id: string; projectId: string; partyId: string; partyNameAr: string | null; partyNameEn: string | null;
  role: string; startsOn: string | null; endsOn: string | null; status: string; notes: string | null;
  version: number; createdAt: string; updatedAt: string;
}
export interface ProjectPhase {
  id: string; projectId: string; code: string; nameAr: string; nameEn: string;
  sequence: number; parallelGroup: string | null; status: string;
  plannedStart: string | null; plannedEnd: string | null; actualStart: string | null; actualEnd: string | null;
  version: number; createdAt: string; updatedAt: string;
}
export interface ProjectDashboard {
  projectId: string; code: string; nameAr: string; nameEn: string; status: string;
  participants: { total: number; byRole: Record<string, number> };
  phases: { total: number; byStatus: Record<string, number>; parallelGroups: number };
  sites: number; tasks: { total: number; open: number }; documents: number;
}

@Injectable()
export class ProjectPlanService {
  constructor(private readonly db: DatabaseService) {}

  private mapParticipant(r: Row): ProjectParticipant {
    return {
      id: String(r.id), projectId: String(r.project_id), partyId: String(r.party_id),
      partyNameAr: r.party_name_ar ? String(r.party_name_ar) : null, partyNameEn: r.party_name_en ? String(r.party_name_en) : null,
      role: String(r.role), startsOn: dateOnly(r.starts_on), endsOn: dateOnly(r.ends_on),
      status: String(r.status), notes: r.notes ? String(r.notes) : null,
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }
  private mapPhase(r: Row): ProjectPhase {
    return {
      id: String(r.id), projectId: String(r.project_id), code: String(r.code),
      nameAr: String(r.name_ar), nameEn: String(r.name_en), sequence: Number(r.sequence),
      parallelGroup: r.parallel_group ? String(r.parallel_group) : null, status: String(r.status),
      plannedStart: dateOnly(r.planned_start), plannedEnd: dateOnly(r.planned_end),
      actualStart: dateOnly(r.actual_start), actualEnd: dateOnly(r.actual_end),
      version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    };
  }

  private async projectRow(projectId: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT id,code,name_ar,name_en,status FROM projects WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [projectId, entity]);
    if (!rows[0]) throw new NotFoundException('Project not found for legal entity');
    return rows[0];
  }

  private async audit(actor: Actor, entity: string, action: string, type: string, id: string, before: unknown, after: unknown, c: Queryable) {
    await c.query(
      `INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), entity, actor.id, actor.role, action, type, id, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }

  async listParticipants(projectId: string, entity: string) {
    await this.projectRow(projectId, entity);
    const { rows } = await this.db.query<Row>(
      `SELECT pp.*, p.name_ar AS party_name_ar, p.name_en AS party_name_en
       FROM project_participants pp JOIN parties p ON p.id=pp.party_id
       WHERE pp.project_id=$1::uuid ORDER BY pp.created_at`, [projectId]);
    return rows.map((r) => this.mapParticipant(r));
  }

  async createParticipant(projectId: string, input: CreateParticipantDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      await this.projectRow(projectId, input.legalEntityId, c);
      const party = await c.query<Row>(
        'SELECT 1 AS ok FROM parties WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [input.partyId, input.legalEntityId]);
      if (!party.rows[0]) throw new BadRequestException('Party does not belong to legal entity');
      if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) {
        throw new BadRequestException('Participant end date must be on or after its start date');
      }
      const id = randomUUID();
      try {
        await c.query(
          `INSERT INTO project_participants(id,project_id,party_id,role,starts_on,ends_on,notes,created_by,updated_by)
           VALUES($1,$2::uuid,$3::uuid,$4,$5::date,$6::date,$7,$8,$8)`,
          [id, projectId, input.partyId, input.role, input.startsOn ?? null, input.endsOn ?? null, input.notes ?? null, actor.id]);
      } catch (error) {
        if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
          throw new ConflictException('This party already holds that role on the project');
        }
        throw error;
      }
      const { rows } = await c.query<Row>(
        `SELECT pp.*, p.name_ar AS party_name_ar, p.name_en AS party_name_en FROM project_participants pp
         JOIN parties p ON p.id=pp.party_id WHERE pp.id=$1::uuid`, [id]);
      const created = this.mapParticipant(rows[0]);
      await this.audit(actor, input.legalEntityId, 'project_participant.created', 'project_participant', id, null, created, c);
      return created;
    });
  }

  async updateParticipant(id: string, input: UpdateParticipantDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows: found } = await c.query<Row>('SELECT * FROM project_participants WHERE id=$1::uuid', [id]);
      if (!found[0]) throw new NotFoundException('Project participant not found');
      const projectId = String(found[0].project_id);
      await this.projectRow(projectId, input.legalEntityId, c);
      const before = this.mapParticipant(found[0]);
      const { rows } = await c.query<Row>(
        `UPDATE project_participants SET starts_on=COALESCE($3::date,starts_on), ends_on=COALESCE($4::date,ends_on),
           status=COALESCE($5::text,status), notes=COALESCE($6::text,notes), version=version+1, updated_by=$7, updated_at=now()
         WHERE id=$1::uuid AND version=$2 RETURNING id`,
        [id, input.expectedVersion, input.startsOn ?? null, input.endsOn ?? null, input.status ?? null, input.notes ?? null, actor.id]);
      if (!rows[0]) throw new ConflictException({ message: 'Project participant version conflict', serverVersion: before.version, serverSnapshot: before });
      const { rows: after } = await c.query<Row>(
        `SELECT pp.*, p.name_ar AS party_name_ar, p.name_en AS party_name_en FROM project_participants pp
         JOIN parties p ON p.id=pp.party_id WHERE pp.id=$1::uuid`, [id]);
      const updated = this.mapParticipant(after[0]);
      await this.audit(actor, input.legalEntityId, 'project_participant.updated', 'project_participant', id, before, updated, c);
      return updated;
    });
  }

  async listPhases(projectId: string, entity: string) {
    await this.projectRow(projectId, entity);
    const { rows } = await this.db.query<Row>(
      'SELECT * FROM project_phases WHERE project_id=$1::uuid ORDER BY sequence, code', [projectId]);
    return rows.map((r) => this.mapPhase(r));
  }

  async createPhase(projectId: string, input: CreatePhaseDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      await this.projectRow(projectId, input.legalEntityId, c);
      if (input.plannedStart && input.plannedEnd && input.plannedEnd < input.plannedStart) {
        throw new BadRequestException('Phase planned end must be on or after its planned start');
      }
      const id = randomUUID();
      try {
        await c.query(
          `INSERT INTO project_phases(id,project_id,code,name_ar,name_en,sequence,parallel_group,planned_start,planned_end,created_by,updated_by)
           VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$8::date,$9::date,$10,$10)`,
          [id, projectId, input.code, input.nameAr, input.nameEn, input.sequence ?? 1, input.parallelGroup ?? null,
            input.plannedStart ?? null, input.plannedEnd ?? null, actor.id]);
      } catch (error) {
        if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
          throw new ConflictException(`Phase code already exists on this project: ${input.code}`);
        }
        throw error;
      }
      const { rows } = await c.query<Row>('SELECT * FROM project_phases WHERE id=$1::uuid', [id]);
      const created = this.mapPhase(rows[0]);
      await this.audit(actor, input.legalEntityId, 'project_phase.created', 'project_phase', id, null, created, c);
      return created;
    });
  }

  async updatePhase(id: string, input: UpdatePhaseDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows: found } = await c.query<Row>('SELECT * FROM project_phases WHERE id=$1::uuid', [id]);
      if (!found[0]) throw new NotFoundException('Project phase not found');
      await this.projectRow(String(found[0].project_id), input.legalEntityId, c);
      const before = this.mapPhase(found[0]);
      const { rows } = await c.query<Row>(
        `UPDATE project_phases SET name_ar=COALESCE($3::text,name_ar), name_en=COALESCE($4::text,name_en),
           sequence=COALESCE($5::int,sequence), parallel_group=COALESCE($6::text,parallel_group),
           status=COALESCE($7::text,status), planned_start=COALESCE($8::date,planned_start),
           planned_end=COALESCE($9::date,planned_end), actual_start=COALESCE($10::date,actual_start),
           actual_end=COALESCE($11::date,actual_end), version=version+1, updated_by=$12, updated_at=now()
         WHERE id=$1::uuid AND version=$2 RETURNING id`,
        [id, input.expectedVersion, input.nameAr ?? null, input.nameEn ?? null, input.sequence ?? null,
          input.parallelGroup ?? null, input.status ?? null, input.plannedStart ?? null, input.plannedEnd ?? null,
          input.actualStart ?? null, input.actualEnd ?? null, actor.id]);
      if (!rows[0]) throw new ConflictException({ message: 'Project phase version conflict', serverVersion: before.version, serverSnapshot: before });
      const { rows: after } = await c.query<Row>('SELECT * FROM project_phases WHERE id=$1::uuid', [id]);
      const updated = this.mapPhase(after[0]);
      await this.audit(actor, input.legalEntityId, 'project_phase.updated', 'project_phase', id, before, updated, c);
      return updated;
    });
  }

  async dashboard(projectId: string, entity: string): Promise<ProjectDashboard> {
    const project = await this.projectRow(projectId, entity);
    const { rows } = await this.db.query<Row>(
      `SELECT
         (SELECT COUNT(*) FROM project_participants WHERE project_id=$1::uuid AND status='active') AS participants,
         (SELECT COUNT(*) FROM project_phases WHERE project_id=$1::uuid) AS phases,
         (SELECT COUNT(*) FROM project_phases WHERE project_id=$1::uuid AND status='active') AS phases_active,
         (SELECT COUNT(*) FROM project_phases WHERE project_id=$1::uuid AND status='completed') AS phases_completed,
         (SELECT COUNT(*) FROM project_phases WHERE project_id=$1::uuid AND status='blocked') AS phases_blocked,
         (SELECT COUNT(DISTINCT parallel_group) FROM project_phases WHERE project_id=$1::uuid AND parallel_group IS NOT NULL) AS parallel_groups,
         (SELECT COUNT(*) FROM sites WHERE project_id=$1::uuid AND status<>'archived') AS sites,
         (SELECT COUNT(*) FROM workflow_tasks WHERE project_id=$1::uuid) AS tasks,
         (SELECT COUNT(*) FROM workflow_tasks WHERE project_id=$1::uuid AND status IN ('open','in_progress')) AS tasks_open,
         (SELECT COUNT(*) FROM documents WHERE project_id=$1::uuid) AS documents`,
      [projectId]);
    const row = rows[0] ?? {};
    const byRole = await this.db.query<Row>(
      `SELECT role, COUNT(*) AS total FROM project_participants WHERE project_id=$1::uuid AND status='active' GROUP BY role`, [projectId]);
    const roles: Record<string, number> = {};
    for (const r of byRole.rows) roles[String(r.role)] = Number(r.total);
    return {
      projectId, code: String(project.code), nameAr: String(project.name_ar), nameEn: String(project.name_en),
      status: String(project.status),
      participants: { total: Number(row.participants ?? 0), byRole: roles },
      phases: {
        total: Number(row.phases ?? 0),
        byStatus: {
          active: Number(row.phases_active ?? 0),
          completed: Number(row.phases_completed ?? 0),
          blocked: Number(row.phases_blocked ?? 0),
          planned: Number(row.phases ?? 0) - Number(row.phases_active ?? 0) - Number(row.phases_completed ?? 0) - Number(row.phases_blocked ?? 0),
        },
        parallelGroups: Number(row.parallel_groups ?? 0),
      },
      sites: Number(row.sites ?? 0),
      tasks: { total: Number(row.tasks ?? 0), open: Number(row.tasks_open ?? 0) },
      documents: Number(row.documents ?? 0),
    };
  }
}
