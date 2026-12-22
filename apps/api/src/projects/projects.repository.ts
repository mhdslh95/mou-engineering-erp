import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Branch, CreateProjectInput, CreateSiteInput, LegalEntity, Project, Site, UpdateProjectInput, UpdateSiteInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import { containsPattern } from '../common/search';
import type { Actor } from '../common/actor';

type Row = Record<string, unknown>;
const iso = (v: unknown): string => v instanceof Date ? v.toISOString() : String(v);
const dateOnly = (v: unknown): string | null => v == null ? null : typeof v === 'string' ? v.slice(0, 10) : iso(v).slice(0, 10);
const num = (v: unknown): number | null => v == null ? null : Number(v);
export const mapProject = (r: Row): Project => ({
  id: String(r.id), code: String(r.code), nameAr: String(r.name_ar), nameEn: String(r.name_en),
  legalEntityId: String(r.legal_entity_id), branchId: r.branch_id ? String(r.branch_id) : null,
  status: r.status as Project['status'], currency: String(r.currency),
  startDate: dateOnly(r.start_date), plannedEndDate: dateOnly(r.planned_end_date),
  managerName: r.manager_name ? String(r.manager_name) : null, version: Number(r.version),
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});
export const mapSite = (r: Row): Site => ({
  id: String(r.id), projectId: String(r.project_id), legalEntityId: String(r.legal_entity_id), code: String(r.code),
  nameAr: String(r.name_ar), nameEn: String(r.name_en), status: r.status as Site['status'],
  address: r.address ? String(r.address) : null, latitude: num(r.latitude), longitude: num(r.longitude),
  version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

@Injectable()
export class ProjectsRepository {
  constructor(private readonly db: DatabaseService) {}
  private q(client?: Queryable): Queryable { return client ?? this.db; }

  async listLegalEntities(): Promise<LegalEntity[]> {
    const { rows } = await this.db.query<Row>('SELECT * FROM legal_entities ORDER BY code');
    return rows.map(r => ({ id: String(r.id), code: String(r.code), nameAr: String(r.name_ar), nameEn: String(r.name_en), countryCode: String(r.country_code), baseCurrency: String(r.base_currency), status: r.status as LegalEntity['status'], version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) }));
  }
  async listBranches(legalEntityId: string): Promise<Branch[]> {
    const { rows } = await this.db.query<Row>('SELECT * FROM branches WHERE legal_entity_id=$1 ORDER BY code', [legalEntityId]);
    return rows.map(r => ({ id: String(r.id), legalEntityId: String(r.legal_entity_id), code: String(r.code), nameAr: String(r.name_ar), nameEn: String(r.name_en), status: r.status as Branch['status'], version: Number(r.version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) }));
  }
  async listProjects(legalEntityId: string, search?: string, status?: string): Promise<Project[]> {
    const params: unknown[] = [legalEntityId]; const where: string[] = ['legal_entity_id = $1'];
    if (search) { params.push(containsPattern(search)); where.push(`(code ILIKE $${params.length} ESCAPE '!' OR name_ar ILIKE $${params.length} ESCAPE '!' OR name_en ILIKE $${params.length} ESCAPE '!')`); }
    if (status) { params.push(status); where.push(`status = $${params.length}`); }
    const { rows } = await this.db.query<Row>(`SELECT * FROM projects WHERE ${where.join(' AND ')} ORDER BY created_at DESC`, params);
    return rows.map(mapProject);
  }
  async getProject(id: string, legalEntityId: string, client?: Queryable): Promise<Project | null> {
    const { rows } = await this.q(client).query<Row>('SELECT * FROM projects WHERE id=$1 AND legal_entity_id=$2', [id, legalEntityId]);
    return rows[0] ? mapProject(rows[0]) : null;
  }
  async createProject(input: CreateProjectInput, actor: Actor, client?: Queryable): Promise<Project | null> {
    const id = input.id ?? randomUUID();
    const { rows } = await this.q(client).query<Row>(`
      INSERT INTO projects (id,code,name_ar,name_en,legal_entity_id,branch_id,status,currency,start_date,planned_end_date,manager_name,created_by,updated_by)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::date,$11,$12,$12 WHERE EXISTS (SELECT 1 FROM legal_entities WHERE id=$5) AND ($6::uuid IS NULL OR EXISTS (SELECT 1 FROM branches WHERE id=$6 AND legal_entity_id=$5)) RETURNING *`,
      [id,input.code,input.nameAr,input.nameEn,input.legalEntityId,input.branchId ?? null,input.status ?? 'planned',input.currency,input.startDate ?? null,input.plannedEndDate ?? null,input.managerName ?? null,actor.id]);
    return rows[0] ? mapProject(rows[0]) : null;
  }
  async updateProject(id: string, input: UpdateProjectInput, actor: Actor, client?: Queryable): Promise<Project | null> {
    const { rows } = await this.q(client).query<Row>(`
      UPDATE projects SET
        name_ar=COALESCE($2,name_ar), name_en=COALESCE($3,name_en), branch_id=$4,
        status=COALESCE($5,status), currency=COALESCE($6,currency), start_date=$7,
        planned_end_date=$8, manager_name=$9, version=version+1, updated_by=$10, updated_at=now()
      WHERE id=$1 AND legal_entity_id=$12 AND version=$11 AND ($4::uuid IS NULL OR EXISTS (SELECT 1 FROM branches WHERE id=$4 AND legal_entity_id=$12)) RETURNING *`,
      [id,input.nameAr ?? null,input.nameEn ?? null,input.branchId ?? null,input.status ?? null,input.currency ?? null,input.startDate ?? null,input.plannedEndDate ?? null,input.managerName ?? null,actor.id,input.expectedVersion,input.legalEntityId]);
    return rows[0] ? mapProject(rows[0]) : null;
  }
  async listSites(projectId: string, legalEntityId: string): Promise<Site[]> {
    const { rows } = await this.db.query<Row>(`SELECT s.*, p.legal_entity_id FROM sites s
      JOIN projects p ON p.id=s.project_id
      WHERE s.project_id=$1 AND p.legal_entity_id=$2 ORDER BY s.created_at DESC`, [projectId, legalEntityId]);
    return rows.map(mapSite);
  }
  async getSite(id: string, legalEntityId: string, client?: Queryable): Promise<Site | null> {
    const { rows } = await this.q(client).query<Row>(`SELECT s.*, p.legal_entity_id FROM sites s
      JOIN projects p ON p.id=s.project_id WHERE s.id=$1 AND p.legal_entity_id=$2`, [id, legalEntityId]);
    return rows[0] ? mapSite(rows[0]) : null;
  }
  async createSite(input: CreateSiteInput, actor: Actor, client?: Queryable): Promise<Site | null> {
    const id = input.id ?? randomUUID();
    const { rows } = await this.q(client).query<Row>(`
      INSERT INTO sites (id,project_id,code,name_ar,name_en,status,address,latitude,longitude,created_by,updated_by)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10
      WHERE EXISTS (SELECT 1 FROM projects WHERE id=$2 AND legal_entity_id=$11)
      RETURNING *, $11::uuid AS legal_entity_id`,
      [id,input.projectId,input.code,input.nameAr,input.nameEn,input.status ?? 'planned',input.address ?? null,input.latitude ?? null,input.longitude ?? null,actor.id,input.legalEntityId]);
    return rows[0] ? mapSite(rows[0]) : null;
  }
  async updateSite(id: string, input: UpdateSiteInput, actor: Actor, client?: Queryable): Promise<Site | null> {
    const { rows } = await this.q(client).query<Row>(`
      UPDATE sites s SET name_ar=COALESCE($2,s.name_ar), name_en=COALESCE($3,s.name_en),
        status=COALESCE($4,s.status), address=$5, latitude=$6, longitude=$7,
        version=s.version+1, updated_by=$8, updated_at=now()
      FROM projects p
      WHERE s.id=$1 AND s.version=$9 AND p.id=s.project_id AND p.legal_entity_id=$10
      RETURNING s.*, p.legal_entity_id`,
      [id,input.nameAr ?? null,input.nameEn ?? null,input.status ?? null,input.address ?? null,input.latitude ?? null,input.longitude ?? null,actor.id,input.expectedVersion,input.legalEntityId]);
    return rows[0] ? mapSite(rows[0]) : null;
  }
  async audit(actor: Actor, legalEntityId: string, action: string, entityType: string, entityId: string, before: unknown, after: unknown, client?: Queryable): Promise<void> {
    await this.q(client).query(
      'INSERT INTO audit_events (id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [randomUUID(),legalEntityId,actor.id,actor.role,action,entityType,entityId,before ? JSON.stringify(before) : null,after ? JSON.stringify(after) : null]);
  }
}
