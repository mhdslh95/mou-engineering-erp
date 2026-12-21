import { randomUUID as cryptoRandomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import type { AuditEvent, SearchResult } from '@mou/contracts';
import type { Actor } from '../common/actor';
import { containsPattern } from '../common/search';
import { DatabaseService } from '../database/database.service';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class AuditSearchRepository{
 constructor(private readonly db:DatabaseService){}
 async audit(entity:string,filters:{entityType?:string;action?:string;actorId?:string;from?:string;to?:string;limit?:number;offset?:number}={}){
  const limit=Math.min(Math.max(filters.limit??50,1),100);const offset=Math.max(filters.offset??0,0);
  const where=`(legal_entity_id=$1 OR legal_entity_id IS NULL) AND ($2::text IS NULL OR entity_type=$2) AND ($3::text IS NULL OR action=$3) AND ($4::text IS NULL OR actor_id=$4) AND ($5::timestamptz IS NULL OR created_at>=$5) AND ($6::timestamptz IS NULL OR created_at<=$6)`;
  const params=[entity,filters.entityType??null,filters.action??null,filters.actorId??null,filters.from??null,filters.to??null];
  const count=offset===0?await this.db.query<Row>(`SELECT COUNT(*) AS total FROM audit_events WHERE ${where}`,params):null;
  const{rows}=await this.db.query<Row>(`SELECT id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,created_at FROM audit_events WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT $7 OFFSET $8`,[...params,limit,offset]);
  return{items:rows.map((r):AuditEvent=>({id:String(r.id),legalEntityId:r.legal_entity_id?String(r.legal_entity_id):null,actorId:String(r.actor_id),actorRole:String(r.actor_role),action:String(r.action),entityType:String(r.entity_type),entityId:String(r.entity_id),createdAt:iso(r.created_at)})),total:count?Number(count.rows[0].total):null,limit,offset};
 }
 async auditExport(entity:string,filters:{entityType?:string;action?:string;actorId?:string;from?:string;to?:string}={}){const page=await this.audit(entity,{...filters,limit:100,offset:0});const items=[...page.items];let offset=100;while(items.length<1000&&page.total!==null&&items.length<page.total){const next=await this.audit(entity,{...filters,limit:100,offset});if(!next.items.length)break;items.push(...next.items);offset+=100;}const total=page.total??items.length;return{items:items.slice(0,1000),total,truncated:total>1000};}
 async recordExport(actor:Actor,entity:string,filters:unknown,rowCount:number,truncated:boolean){const role=actor.profileId?`profile:${actor.profileId}`:`permission:${actor.permissionUsed??'audit.read'}`;await this.db.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,after_snapshot) VALUES($5::uuid,$1::uuid,$2::text,$3::text,'audit.exported','audit_export',$6::text,$4::jsonb)`,[entity,actor.id,role,JSON.stringify({filters,rowCount,truncated}),cryptoRandomUUID(),entity]);}
 async search(entity:string,q:string){const like=containsPattern(q);const{rows}=await this.db.query<Row>(`
  SELECT 'project' type,id,code,name_ar title_ar,name_en title_en,status FROM projects WHERE legal_entity_id=$1 AND (code ILIKE $2 ESCAPE '!' OR name_ar ILIKE $2 ESCAPE '!' OR name_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'site',s.id,s.code,s.name_ar,s.name_en,s.status FROM sites s JOIN projects p ON p.id=s.project_id WHERE p.legal_entity_id=$1 AND (s.code ILIKE $2 ESCAPE '!' OR s.name_ar ILIKE $2 ESCAPE '!' OR s.name_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'party',id,code,name_ar,name_en,status FROM parties WHERE legal_entity_id=$1 AND (code ILIKE $2 ESCAPE '!' OR name_ar ILIKE $2 ESCAPE '!' OR name_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'catalog_item',id,code,name_ar,name_en,status FROM catalog_items WHERE legal_entity_id=$1 AND (code ILIKE $2 ESCAPE '!' OR name_ar ILIKE $2 ESCAPE '!' OR name_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'document',id,reference_code,title_ar,title_en,status FROM documents WHERE legal_entity_id=$1 AND (COALESCE(reference_code,'') ILIKE $2 ESCAPE '!' OR title_ar ILIKE $2 ESCAPE '!' OR title_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'employee',id,code,name_ar,name_en,status FROM employees WHERE legal_entity_id=$1 AND (code ILIKE $2 ESCAPE '!' OR name_ar ILIKE $2 ESCAPE '!' OR name_en ILIKE $2 ESCAPE '!')
  UNION ALL SELECT 'workflow_task',id,NULL,title_ar,title_en,status FROM workflow_tasks WHERE legal_entity_id=$1 AND (title_ar ILIKE $2 ESCAPE '!' OR title_en ILIKE $2 ESCAPE '!' OR assignee_id ILIKE $2 ESCAPE '!')
  ORDER BY 1,4 LIMIT 100`,[entity,like]);return rows.map((r):SearchResult=>({type:String(r.type),id:String(r.id),code:r.code?String(r.code):null,titleAr:String(r.title_ar),titleEn:String(r.title_en),status:r.status?String(r.status):null}));}
}
