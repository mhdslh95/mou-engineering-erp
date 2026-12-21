import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { CreatePartyContactInput, CreatePartyInput, Party, PartyContact, PartyRole, UpdatePartyContactInput, UpdatePartyInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>; const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class PartiesRepository {
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 private async roles(partyId:string,c?:Queryable):Promise<PartyRole[]>{const{rows}=await this.q(c).query<Row>('SELECT role FROM party_roles WHERE party_id=$1 ORDER BY role',[partyId]);return rows.map(r=>r.role as PartyRole);}
 private async mapParty(r:Row,c?:Queryable):Promise<Party>{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),code:String(r.code),partyType:r.party_type as Party['partyType'],nameAr:String(r.name_ar),nameEn:String(r.name_en),taxId:r.tax_id?String(r.tax_id):null,roles:await this.roles(String(r.id),c),status:r.status as Party['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 private mapContact(r:Row):PartyContact{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),partyId:String(r.party_id),name:String(r.name),jobTitle:r.job_title?String(r.job_title):null,email:r.email?String(r.email):null,phone:r.phone?String(r.phone):null,isPrimary:Boolean(r.is_primary),status:r.status as PartyContact['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 async listParties(entity:string,search=''){const{rows}=await this.db.query<Row>(`SELECT * FROM parties WHERE legal_entity_id=$1 AND ($2='' OR code ILIKE '%'||$2||'%' OR name_ar ILIKE '%'||$2||'%' OR name_en ILIKE '%'||$2||'%') ORDER BY code`,[entity,search]);return Promise.all(rows.map(r=>this.mapParty(r)));}
 async getParty(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT * FROM parties WHERE id=$1 AND legal_entity_id=$2',[id,entity]);return rows[0]?this.mapParty(rows[0],c):null;}
 async createParty(input:CreatePartyInput,actor:Actor,c?:Queryable){
  const{rows}=await this.q(c).query<Row>(`INSERT INTO parties(id,legal_entity_id,code,party_type,name_ar,name_en,tax_id,status,created_by,updated_by)
   SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$9 WHERE EXISTS(SELECT 1 FROM legal_entities WHERE id=$2) RETURNING *`,
   [input.id??randomUUID(),input.legalEntityId,input.code,input.partyType,input.nameAr,input.nameEn,input.taxId??null,input.status??'active',actor.id]);
  if(!rows[0])return null; const party=await this.mapParty(rows[0],c); await this.replaceRoles(party.id,input.roles,c); return this.getParty(party.id,input.legalEntityId,c);
 }
 async updateParty(id:string,input:UpdatePartyInput,actor:Actor,c?:Queryable){
  const{rows}=await this.q(c).query<Row>(`UPDATE parties SET party_type=COALESCE($2,party_type),name_ar=COALESCE($3,name_ar),name_en=COALESCE($4,name_en),tax_id=$5,status=COALESCE($6,status),version=version+1,updated_by=$7,updated_at=now()
   WHERE id=$1 AND legal_entity_id=$8 AND version=$9 RETURNING *`,[id,input.partyType??null,input.nameAr??null,input.nameEn??null,input.taxId??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);
  if(!rows[0])return null; if(input.roles)await this.replaceRoles(id,input.roles,c); return this.getParty(id,input.legalEntityId,c);
 }
 private async replaceRoles(partyId:string,roles:PartyRole[],c?:Queryable){await this.q(c).query('DELETE FROM party_roles WHERE party_id=$1',[partyId]);for(const role of [...new Set(roles)])await this.q(c).query('INSERT INTO party_roles(party_id,role) VALUES($1,$2)',[partyId,role]);}
 async listContacts(partyId:string,entity:string){const{rows}=await this.db.query<Row>('SELECT * FROM party_contacts WHERE party_id=$1 AND legal_entity_id=$2 ORDER BY name',[partyId,entity]);return rows.map(r=>this.mapContact(r)).sort((a,b)=>Number(b.isPrimary)-Number(a.isPrimary)||a.name.localeCompare(b.name));}
 async getContact(id:string,partyId:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT * FROM party_contacts WHERE id=$1 AND party_id=$2 AND legal_entity_id=$3',[id,partyId,entity]);return rows[0]?this.mapContact(rows[0]):null;}
 async createContact(input:CreatePartyContactInput,actor:Actor,c?:Queryable){
  if(input.isPrimary)await this.q(c).query('UPDATE party_contacts SET is_primary=false WHERE party_id=$1 AND legal_entity_id=$2',[input.partyId,input.legalEntityId]);
  const{rows}=await this.q(c).query<Row>(`INSERT INTO party_contacts(id,legal_entity_id,party_id,name,job_title,email,phone,is_primary,status,created_by,updated_by)
   SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10 WHERE EXISTS(SELECT 1 FROM parties WHERE id=$3 AND legal_entity_id=$2) RETURNING *`,
   [input.id??randomUUID(),input.legalEntityId,input.partyId,input.name,input.jobTitle??null,input.email??null,input.phone??null,input.isPrimary??false,input.status??'active',actor.id]);
  return rows[0]?this.mapContact(rows[0]):null;
 }
 async updateContact(id:string,input:UpdatePartyContactInput,actor:Actor,c?:Queryable){
  if(input.isPrimary)await this.q(c).query('UPDATE party_contacts SET is_primary=false WHERE party_id=$1 AND legal_entity_id=$2 AND id<>$3',[input.partyId,input.legalEntityId,id]);
  const{rows}=await this.q(c).query<Row>(`UPDATE party_contacts SET name=COALESCE($2,name),job_title=$3,email=$4,phone=$5,is_primary=COALESCE($6,is_primary),status=COALESCE($7,status),version=version+1,updated_by=$8,updated_at=now()
   WHERE id=$1 AND party_id=$9 AND legal_entity_id=$10 AND version=$11 RETURNING *`,[id,input.name??null,input.jobTitle??null,input.email??null,input.phone??null,input.isPrimary??null,input.status??null,actor.id,input.partyId,input.legalEntityId,input.expectedVersion]);
  return rows[0]?this.mapContact(rows[0]):null;
 }
 async audit(actor:Actor,entity:string,action:string,type:string,id:string,before:unknown,after:unknown,c?:Queryable){await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[randomUUID(),entity,actor.id,actor.role,action,type,id,before?JSON.stringify(before):null,after?JSON.stringify(after):null]);}
}
