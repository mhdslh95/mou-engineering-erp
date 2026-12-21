import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { CatalogItem, CreateCatalogItemInput, UpdateCatalogItemInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import { containsPattern } from '../common/search';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class CatalogRepository{
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 private map(r:Row):CatalogItem{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),itemType:r.item_type as CatalogItem['itemType'],code:String(r.code),nameAr:String(r.name_ar),nameEn:String(r.name_en),category:String(r.category),unitId:r.unit_id?String(r.unit_id):null,specification:r.specification?String(r.specification):null,status:r.status as CatalogItem['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 async list(entity:string,itemType?:string,search='',limit?:number){const{rows}=await this.db.query<Row>(`SELECT * FROM catalog_items WHERE legal_entity_id=$1 AND ($2='' OR item_type=$2) AND ($3='' OR code ILIKE $4 ESCAPE '!' OR name_ar ILIKE $4 ESCAPE '!' OR name_en ILIKE $4 ESCAPE '!') ORDER BY item_type,category,code${limit?` LIMIT ${Math.floor(limit)}`:''}`,[entity,itemType??'',search,containsPattern(search)]);return rows.map(r=>this.map(r));}
 async count(entity:string,itemType?:string,search=''){const{rows}=await this.db.query<Row>(`SELECT COUNT(*) AS total FROM catalog_items WHERE legal_entity_id=$1 AND ($2='' OR item_type=$2) AND ($3='' OR code ILIKE $4 ESCAPE '!' OR name_ar ILIKE $4 ESCAPE '!' OR name_en ILIKE $4 ESCAPE '!')`,[entity,itemType??'',search,containsPattern(search)]);return Number(rows[0].total);}
 async get(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT * FROM catalog_items WHERE id=$1 AND legal_entity_id=$2',[id,entity]);return rows[0]?this.map(rows[0]):null;}
 async create(input:CreateCatalogItemInput,actor:Actor,c?:Queryable){
  const checks=await this.q(c).query<Row>(`SELECT EXISTS(SELECT 1 FROM legal_entities WHERE id=$1) AS entity_ok,
   ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM units_of_measure WHERE id=$2 AND status='active')) AS unit_ok`,[input.legalEntityId,input.unitId??null]);
  if(!checks.rows[0].entity_ok||!checks.rows[0].unit_ok)return null;
  const{rows}=await this.q(c).query<Row>(`INSERT INTO catalog_items(id,legal_entity_id,item_type,code,name_ar,name_en,category,unit_id,specification,status,created_by,updated_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING *`,[input.id??randomUUID(),input.legalEntityId,input.itemType,input.code,input.nameAr,input.nameEn,input.category,input.unitId??null,input.specification??null,input.status??'active',actor.id]);
  return this.map(rows[0]);
 }
 async update(id:string,input:UpdateCatalogItemInput,actor:Actor,c?:Queryable){
  const{rows}=await this.q(c).query<Row>(`UPDATE catalog_items SET name_ar=COALESCE($2,name_ar),name_en=COALESCE($3,name_en),category=COALESCE($4,category),unit_id=$5,specification=$6,status=COALESCE($7,status),version=version+1,updated_by=$8,updated_at=now()
   WHERE id=$1 AND legal_entity_id=$9 AND version=$10 RETURNING *`,[id,input.nameAr??null,input.nameEn??null,input.category??null,input.unitId??null,input.specification??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);
  return rows[0]?this.map(rows[0]):null;
 }
 async audit(actor:Actor,entity:string,action:string,id:string,before:unknown,after:unknown,c?:Queryable,type='catalog_item'){await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$9,$6,$7,$8)`,[randomUUID(),entity,actor.id,actor.role,action,id,before?JSON.stringify(before):null,JSON.stringify(after),type]);}
}
