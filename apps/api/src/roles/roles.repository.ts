import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { CreateRoleAssignmentInput, CreateRoleInput, PermissionKey, Role, RoleAssignment, UpdateRoleInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class RolesRepository{
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 private map(r:Row):Role{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),description:r.description?String(r.description):null,permissions:(r.permissions as PermissionKey[]|null)??[],status:r.status as Role['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 private select=`SELECT r.id,r.legal_entity_id,r.code,r.name_ar,r.name_en,r.description,r.status,r.version,r.created_at,r.updated_at,COALESCE(json_agg(rp.permission_key ORDER BY rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'[]'::json) AS permissions FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id`;
 async list(entity:string){const{rows}=await this.db.query<Row>(`${this.select} WHERE r.legal_entity_id=$1 GROUP BY r.id ORDER BY r.name_ar`,[entity]);return rows.map(r=>this.map(r));}
 async get(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>(`${this.select} WHERE r.id=$1 AND r.legal_entity_id=$2 GROUP BY r.id`,[id,entity]);return rows[0]?this.map(rows[0]):null;}
 async create(input:CreateRoleInput,actor:Actor,c?:Queryable){
  const entity=await this.q(c).query<Row>('SELECT EXISTS(SELECT 1 FROM legal_entities WHERE id=$1) ok',[input.legalEntityId]);if(!entity.rows[0].ok)return null;
  const id=input.id??randomUUID();
  await this.q(c).query(`INSERT INTO roles(id,legal_entity_id,code,name_ar,name_en,description,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8)`,[id,input.legalEntityId,input.code,input.nameAr,input.nameEn,input.description??null,input.status??'active',actor.id]);
  for(const permission of [...new Set(input.permissions??[])])await this.q(c).query('INSERT INTO role_permissions(role_id,permission_key) VALUES($1,$2)',[id,permission]);
  return this.get(id,input.legalEntityId,c);
 }
 async update(id:string,input:UpdateRoleInput,actor:Actor,c?:Queryable){
  const{rows}=await this.q(c).query<Row>(`UPDATE roles SET code=COALESCE($2,code),name_ar=COALESCE($3,name_ar),name_en=COALESCE($4,name_en),description=$5,status=COALESCE($6,status),version=version+1,updated_by=$7,updated_at=now() WHERE id=$1 AND legal_entity_id=$8 AND version=$9 RETURNING id`,[id,input.code??null,input.nameAr??null,input.nameEn??null,input.description??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);
  if(!rows[0])return null;
  if(input.permissions){await this.q(c).query('DELETE FROM role_permissions WHERE role_id=$1',[id]);for(const permission of [...new Set(input.permissions)])await this.q(c).query('INSERT INTO role_permissions(role_id,permission_key) VALUES($1,$2)',[id,permission]);}
  return this.get(id,input.legalEntityId,c);
 }
 async listAssignments(entity:string,actorId?:string){const{rows}=await this.db.query<Row>(`SELECT * FROM role_assignments WHERE legal_entity_id=$1 AND ($2::text IS NULL OR actor_id=$2) ORDER BY created_at DESC`,[entity,actorId??null]);return rows.map((r):RoleAssignment=>({id:String(r.id),legalEntityId:String(r.legal_entity_id),roleId:String(r.role_id),actorId:String(r.actor_id),projectId:r.project_id?String(r.project_id):null,siteId:r.site_id?String(r.site_id):null,status:r.status as RoleAssignment['status'],createdAt:iso(r.created_at)}));}
 async createAssignment(input:CreateRoleAssignmentInput,actor:Actor,c?:Queryable){
  const checks=await this.q(c).query<Row>(`SELECT EXISTS(SELECT 1 FROM roles WHERE id=$2 AND legal_entity_id=$1 AND status='active') role_ok,
   ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM projects WHERE id=$3 AND legal_entity_id=$1)) project_ok,
   ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM sites s JOIN projects p ON p.id=s.project_id WHERE s.id=$4 AND p.legal_entity_id=$1)) site_ok`,[input.legalEntityId,input.roleId,input.projectId??null,input.siteId??null]);
  const r=checks.rows[0];if(!r.role_ok||!r.project_ok||!r.site_ok)return null;
  const{rows}=await this.q(c).query<Row>(`INSERT INTO role_assignments(id,legal_entity_id,role_id,actor_id,project_id,site_id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[input.id??randomUUID(),input.legalEntityId,input.roleId,input.actorId,input.projectId??null,input.siteId??null,actor.id]);
  const row=rows[0];return{id:String(row.id),legalEntityId:String(row.legal_entity_id),roleId:String(row.role_id),actorId:String(row.actor_id),projectId:row.project_id?String(row.project_id):null,siteId:row.site_id?String(row.site_id):null,status:row.status as RoleAssignment['status'],createdAt:iso(row.created_at)} as RoleAssignment;
 }
 async archiveAssignment(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>(`UPDATE role_assignments SET status='archived' WHERE id=$1 AND legal_entity_id=$2 RETURNING *`,[id,entity]);if(!rows[0])return null;const r=rows[0];return{id:String(r.id),legalEntityId:String(r.legal_entity_id),roleId:String(r.role_id),actorId:String(r.actor_id),projectId:r.project_id?String(r.project_id):null,siteId:r.site_id?String(r.site_id):null,status:r.status as RoleAssignment['status'],createdAt:iso(r.created_at)} as RoleAssignment;}
 async check(entity:string,actorId:string,permission:PermissionKey,projectId?:string,siteId?:string){const{rows}=await this.db.query<Row>(`SELECT EXISTS(
   SELECT 1 FROM role_assignments a JOIN roles r ON r.id=a.role_id JOIN role_permissions rp ON rp.role_id=r.id
   WHERE a.legal_entity_id=$1 AND a.actor_id=$2 AND rp.permission_key=$3 AND a.status='active' AND r.status='active'
   AND (a.project_id IS NULL OR a.project_id=$4) AND (a.site_id IS NULL OR a.site_id=$5)) allowed`,[entity,actorId,permission,projectId??null,siteId??null]);return Boolean(rows[0].allowed);}
 async activeAssignments(roleId:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT COUNT(*) AS total FROM role_assignments WHERE role_id=$1 AND legal_entity_id=$2 AND status=\'active\'',[roleId,entity]);return Number(rows[0].total);}
 async audit(actor:Actor,entity:string,action:string,type:string,id:string,before:unknown,after:unknown,c?:Queryable){await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[randomUUID(),entity,actor.id,actor.role,action,type,id,before?JSON.stringify(before):null,JSON.stringify(after)]);}
}
