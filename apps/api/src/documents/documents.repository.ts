import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { CreateDocumentInput, CreateDocumentVersionInput, DocumentRecord, DocumentVersion, UpdateDocumentInput } from '@mou/contracts';
import { DatabaseService, Queryable } from '../database/database.service';
import { containsPattern } from '../common/search';
import type { Actor } from '../common/actor';
type Row=Record<string,unknown>;const iso=(v:unknown)=>v instanceof Date?v.toISOString():String(v);
@Injectable() export class DocumentsRepository{
 constructor(private readonly db:DatabaseService){}
 private q(c?:Queryable){return c??this.db;}
 private map(r:Row):DocumentRecord{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),projectId:r.project_id?String(r.project_id):null,siteId:r.site_id?String(r.site_id):null,partyId:r.party_id?String(r.party_id):null,documentType:String(r.document_type),titleAr:String(r.title_ar),titleEn:String(r.title_en),referenceCode:r.reference_code?String(r.reference_code):null,status:r.status as DocumentRecord['status'],version:Number(r.version),createdAt:iso(r.created_at),updatedAt:iso(r.updated_at)};}
 private mapVersion(r:Row):DocumentVersion{return{id:String(r.id),legalEntityId:String(r.legal_entity_id),documentId:String(r.document_id),versionNumber:Number(r.version_number),fileName:String(r.file_name),mimeType:String(r.mime_type),sizeBytes:Number(r.size_bytes),sha256:String(r.sha256),storageKey:r.storage_key?String(r.storage_key):null,status:r.status as DocumentVersion['status'],createdAt:iso(r.created_at)};}
 async list(entity:string,search='',filters:{projectId?:string;siteId?:string;partyId?:string}={}){const{rows}=await this.db.query<Row>(`SELECT * FROM documents WHERE legal_entity_id=$1 AND ($2='' OR title_ar ILIKE $6 ESCAPE '!' OR title_en ILIKE $6 ESCAPE '!' OR COALESCE(reference_code,'') ILIKE $6 ESCAPE '!') AND ($3::uuid IS NULL OR project_id=$3) AND ($4::uuid IS NULL OR site_id=$4) AND ($5::uuid IS NULL OR party_id=$5) ORDER BY created_at DESC`,[entity,search,filters.projectId??null,filters.siteId??null,filters.partyId??null,containsPattern(search)]);return rows.map(r=>this.map(r));}
 async get(id:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('SELECT * FROM documents WHERE id=$1 AND legal_entity_id=$2',[id,entity]);return rows[0]?this.map(rows[0]):null;}
 async validateScope(input:{legalEntityId:string;projectId?:string|null;siteId?:string|null;partyId?:string|null},c?:Queryable){
  const checks=await this.q(c).query<Row>(`SELECT EXISTS(SELECT 1 FROM legal_entities WHERE id=$1) AS entity_ok,
   ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM projects WHERE id=$2 AND legal_entity_id=$1)) AS project_ok,
   ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM sites s JOIN projects p ON p.id=s.project_id WHERE s.id=$3 AND p.legal_entity_id=$1)) AS site_ok,
   ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM parties WHERE id=$4 AND legal_entity_id=$1)) AS party_ok`,
   [input.legalEntityId,input.projectId??null,input.siteId??null,input.partyId??null]);
  const row=checks.rows[0];return Boolean(row.entity_ok&&row.project_ok&&row.site_ok&&row.party_ok);
 }
 async create(input:CreateDocumentInput,actor:Actor,c?:Queryable){
  if(!await this.validateScope(input,c))return null;
  const{rows}=await this.q(c).query<Row>(`INSERT INTO documents(id,legal_entity_id,project_id,site_id,party_id,document_type,title_ar,title_en,reference_code,status,created_by,updated_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING *`,[input.id??randomUUID(),input.legalEntityId,input.projectId??null,input.siteId??null,input.partyId??null,input.documentType,input.titleAr,input.titleEn,input.referenceCode??null,input.status??'active',actor.id]);
  return this.map(rows[0]);
 }
 async update(id:string,input:UpdateDocumentInput,actor:Actor,c?:Queryable){
  if(!await this.validateScope(input,c))return 'invalid-scope' as const;
  const{rows}=await this.q(c).query<Row>(`UPDATE documents SET project_id=$2,site_id=$3,party_id=$4,document_type=COALESCE($5,document_type),title_ar=COALESCE($6,title_ar),title_en=COALESCE($7,title_en),reference_code=$8,status=COALESCE($9,status),version=version+1,updated_by=$10,updated_at=now()
   WHERE id=$1 AND legal_entity_id=$11 AND version=$12 RETURNING *`,[id,input.projectId??null,input.siteId??null,input.partyId??null,input.documentType??null,input.titleAr??null,input.titleEn??null,input.referenceCode??null,input.status??null,actor.id,input.legalEntityId,input.expectedVersion]);
  return rows[0]?this.map(rows[0]):null;
 }
 async listVersions(documentId:string,entity:string){const{rows}=await this.db.query<Row>('SELECT * FROM document_versions WHERE document_id=$1 AND legal_entity_id=$2 ORDER BY version_number DESC',[documentId,entity]);return rows.map(r=>this.mapVersion(r));}
 async createVersion(documentId:string,input:CreateDocumentVersionInput,actor:Actor,c?:Queryable){
  const doc=await this.get(documentId,input.legalEntityId,c);if(!doc)return null;
  const next=await this.q(c).query<Row>('SELECT COALESCE(MAX(version_number),0)+1 AS next FROM document_versions WHERE document_id=$1',[documentId]);
  const{rows}=await this.q(c).query<Row>(`INSERT INTO document_versions(id,legal_entity_id,document_id,version_number,file_name,mime_type,size_bytes,sha256,storage_key,created_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,[input.id??randomUUID(),input.legalEntityId,documentId,Number(next.rows[0].next),input.fileName,input.mimeType,input.sizeBytes,input.sha256.toLowerCase(),input.storageKey??null,actor.id]);
  return this.mapVersion(rows[0]);
 }
 async getVersion(documentId:string,versionId:string,entity:string){const{rows}=await this.db.query<Row>('SELECT * FROM document_versions WHERE id=$1 AND document_id=$2 AND legal_entity_id=$3',[versionId,documentId,entity]);return rows[0]?this.mapVersion(rows[0]):null;}
 async deleteVersion(documentId:string,versionId:string,entity:string,c?:Queryable){const{rows}=await this.q(c).query<Row>('DELETE FROM document_versions WHERE id=$1 AND document_id=$2 AND legal_entity_id=$3 RETURNING *',[versionId,documentId,entity]);return rows[0]?this.mapVersion(rows[0]):null;}
 async audit(actor:Actor,entity:string,action:string,type:string,id:string,before:unknown,after:unknown,c?:Queryable){await this.q(c).query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[randomUUID(),entity,actor.id,actor.role,action,type,id,before?JSON.stringify(before):null,JSON.stringify(after)]);}
}
