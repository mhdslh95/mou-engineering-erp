import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Branch, CreateBranchInput, CreateDepartmentInput, CreateLegalEntityInput, Department, LegalEntity, UpdateBranchInput, UpdateDepartmentInput, UpdateLegalEntityInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
type Row = Record<string, unknown>;
const iso = (v: unknown) => v instanceof Date ? v.toISOString() : String(v);
export const mapLegalEntity = (r: Row): LegalEntity => ({ id:String(r.id),code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),countryCode:String(r.country_code),baseCurrency:String(r.base_currency),status:r.status as LegalEntity['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at) });
export const mapBranch = (r: Row): Branch => ({ id:String(r.id),legalEntityId:String(r.legal_entity_id),code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),status:r.status as Branch['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at) });
export const mapDepartment = (r: Row): Department => ({ id:String(r.id),legalEntityId:String(r.legal_entity_id),branchId:r.branch_id?String(r.branch_id):null,code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),status:r.status as Department['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at) });

@Injectable()
export class OrganizationRepository {
  constructor(private readonly db: DatabaseService) {}
  private q(client?: Queryable) { return client ?? this.db; }
  async listLegalEntities() { const {rows}=await this.db.query<Row>('SELECT * FROM legal_entities ORDER BY code'); return rows.map(mapLegalEntity); }
  async getLegalEntity(id:string, client?:Queryable) { const {rows}=await this.q(client).query<Row>('SELECT * FROM legal_entities WHERE id=$1',[id]); return rows[0]?mapLegalEntity(rows[0]):null; }
  async createLegalEntity(input:CreateLegalEntityInput, client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency,status)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[input.id??randomUUID(),input.code,input.nameAr,input.nameEn,input.countryCode,input.baseCurrency,input.status??'active']);
    return mapLegalEntity(rows[0]);
  }
  async updateLegalEntity(id:string,input:UpdateLegalEntityInput,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`UPDATE legal_entities SET name_ar=COALESCE($2,name_ar),name_en=COALESCE($3,name_en),
      country_code=COALESCE($4,country_code),base_currency=COALESCE($5,base_currency),status=COALESCE($6,status),version=version+1,updated_at=now()
      WHERE id=$1 AND version=$7 RETURNING *`,[id,input.nameAr??null,input.nameEn??null,input.countryCode??null,input.baseCurrency??null,input.status??null,input.expectedVersion]);
    return rows[0]?mapLegalEntity(rows[0]):null;
  }
  async legalEntityDependencyCounts(id:string,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`SELECT
      (SELECT count(*) FROM branches WHERE legal_entity_id=$1) AS branches,
      (SELECT count(*) FROM departments WHERE legal_entity_id=$1) AS departments,
      (SELECT count(*) FROM projects WHERE legal_entity_id=$1) AS projects`,[id]);
    return { branches:Number(rows[0].branches), departments:Number(rows[0].departments), projects:Number(rows[0].projects) };
  }
  async listBranches(legalEntityId:string) { const {rows}=await this.db.query<Row>('SELECT * FROM branches WHERE legal_entity_id=$1 ORDER BY code',[legalEntityId]); return rows.map(mapBranch); }
  async getBranch(id:string,legalEntityId:string,client?:Queryable) { const {rows}=await this.q(client).query<Row>('SELECT * FROM branches WHERE id=$1 AND legal_entity_id=$2',[id,legalEntityId]); return rows[0]?mapBranch(rows[0]):null; }
  async createBranch(input:CreateBranchInput,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`INSERT INTO branches(id,legal_entity_id,code,name_ar,name_en,status)
      SELECT $1,$2,$3,$4,$5,$6 WHERE EXISTS(SELECT 1 FROM legal_entities WHERE id=$2) RETURNING *`,
      [input.id??randomUUID(),input.legalEntityId,input.code,input.nameAr,input.nameEn,input.status??'active']);
    return rows[0]?mapBranch(rows[0]):null;
  }
  async updateBranch(id:string,input:UpdateBranchInput,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`UPDATE branches SET name_ar=COALESCE($2,name_ar),name_en=COALESCE($3,name_en),status=COALESCE($4,status),version=version+1,updated_at=now()
      WHERE id=$1 AND legal_entity_id=$5 AND version=$6 RETURNING *`,[id,input.nameAr??null,input.nameEn??null,input.status??null,input.legalEntityId,input.expectedVersion]);
    return rows[0]?mapBranch(rows[0]):null;
  }
  async listDepartments(legalEntityId:string) { const {rows}=await this.db.query<Row>('SELECT * FROM departments WHERE legal_entity_id=$1 ORDER BY code',[legalEntityId]); return rows.map(mapDepartment); }
  async getDepartment(id:string,legalEntityId:string,client?:Queryable) { const {rows}=await this.q(client).query<Row>('SELECT * FROM departments WHERE id=$1 AND legal_entity_id=$2',[id,legalEntityId]); return rows[0]?mapDepartment(rows[0]):null; }
  async createDepartment(input:CreateDepartmentInput,actor:Actor,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`INSERT INTO departments(id,legal_entity_id,branch_id,code,name_ar,name_en,status,created_by,updated_by)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,$8 WHERE EXISTS(SELECT 1 FROM legal_entities WHERE id=$2)
      AND ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=$3 AND legal_entity_id=$2)) RETURNING *`,
      [input.id??randomUUID(),input.legalEntityId,input.branchId??null,input.code,input.nameAr,input.nameEn,input.status??'active',actor.id]);
    return rows[0]?mapDepartment(rows[0]):null;
  }
  async updateDepartment(id:string,input:UpdateDepartmentInput,actor:Actor,client?:Queryable) {
    const {rows}=await this.q(client).query<Row>(`UPDATE departments SET branch_id=$2,name_ar=COALESCE($3,name_ar),name_en=COALESCE($4,name_en),status=COALESCE($5,status),version=version+1,updated_by=$6,updated_at=now()
      WHERE id=$1 AND legal_entity_id=$7 AND version=$8
      AND ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=$2 AND legal_entity_id=$7)) RETURNING *`,
      [id,input.branchId??null,input.nameAr??null,input.nameEn??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);
    return rows[0]?mapDepartment(rows[0]):null;
  }
  async audit(actor:Actor,legalEntityId:string,action:string,entityType:string,entityId:string,before:unknown,after:unknown,client?:Queryable) {
    await this.q(client).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[randomUUID(),legalEntityId,actor.id,actor.role,action,entityType,entityId,before?JSON.stringify(before):null,after?JSON.stringify(after):null]);
  }
}
