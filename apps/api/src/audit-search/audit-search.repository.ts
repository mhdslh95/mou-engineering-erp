import { Injectable } from '@nestjs/common';
import type { AuditEvent, SearchResult } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class AuditSearchRepository{
 constructor(private readonly db:DatabaseService){}
 async audit(entity:string,filters:{entityType?:string;action?:string;actorId?:string}={}){const{rows}=await this.db.query<Row>(`SELECT id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,created_at FROM audit_events WHERE (legal_entity_id=$1 OR legal_entity_id IS NULL) AND ($2::text IS NULL OR entity_type=$2) AND ($3::text IS NULL OR action=$3) AND ($4::text IS NULL OR actor_id=$4) ORDER BY created_at DESC LIMIT 200`,[entity,filters.entityType??null,filters.action??null,filters.actorId??null]);return rows.map((r):AuditEvent=>({id:String(r.id),legalEntityId:r.legal_entity_id?String(r.legal_entity_id):null,actorId:String(r.actor_id),actorRole:String(r.actor_role),action:String(r.action),entityType:String(r.entity_type),entityId:String(r.entity_id),createdAt:iso(r.created_at)}));}
 async search(entity:string,q:string){const like=`%${q}%`;const{rows}=await this.db.query<Row>(`
  SELECT 'project' type,id,code,name_ar title_ar,name_en title_en,status FROM projects WHERE legal_entity_id=$1 AND (code ILIKE $2 OR name_ar ILIKE $2 OR name_en ILIKE $2)
  UNION ALL SELECT 'party',id,code,name_ar,name_en,status FROM parties WHERE legal_entity_id=$1 AND (code ILIKE $2 OR name_ar ILIKE $2 OR name_en ILIKE $2)
  UNION ALL SELECT 'catalog_item',id,code,name_ar,name_en,status FROM catalog_items WHERE legal_entity_id=$1 AND (code ILIKE $2 OR name_ar ILIKE $2 OR name_en ILIKE $2)
  UNION ALL SELECT 'document',id,reference_code,title_ar,title_en,status FROM documents WHERE legal_entity_id=$1 AND (COALESCE(reference_code,'') ILIKE $2 OR title_ar ILIKE $2 OR title_en ILIKE $2)
  UNION ALL SELECT 'workflow_task',id,NULL,title_ar,title_en,status FROM workflow_tasks WHERE legal_entity_id=$1 AND (title_ar ILIKE $2 OR title_en ILIKE $2 OR assignee_id ILIKE $2)
  ORDER BY 1,4 LIMIT 100`,[entity,like]);return rows.map((r):SearchResult=>({type:String(r.type),id:String(r.id),code:r.code?String(r.code):null,titleAr:String(r.title_ar),titleEn:String(r.title_en),status:r.status?String(r.status):null}));}
}
