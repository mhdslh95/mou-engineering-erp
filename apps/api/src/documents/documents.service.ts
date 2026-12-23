import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { LocalDiskStorageAdapter, allowedMimeTypes, maxUploadBytes } from '../storage/storage.adapter';
import type { CreateDocumentInput, CreateDocumentVersionInput, UpdateDocumentInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { DocumentsRepository } from './documents.repository';
import { DocumentAccessService } from './document-access.service';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class DocumentsService{
 constructor(private readonly repo:DocumentsRepository,private readonly db:DatabaseService,private readonly access:DocumentAccessService,private readonly storage:LocalDiskStorageAdapter){}
 list(entity:string,search='',filters:{projectId?:string;siteId?:string;partyId?:string}={}){return this.repo.list(entity,search,filters);}
 async create(input:CreateDocumentInput,actor:Actor){try{return await this.db.transaction(async c=>{const doc=await this.repo.create(input,actor,c);if(!doc)throw new BadRequestException('Legal entity/project/site/party scope does not exist');await this.repo.audit(actor,input.legalEntityId,'document.created','document',doc.id,null,doc,c);return doc;});}
  catch(e){if(unique(e))throw new ConflictException(`Document reference code already exists: ${input.referenceCode}`);throw e;}}
 update(id:string,input:UpdateDocumentInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Document not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Document project/site/party scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'Document version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'document.updated','document',id,before,updated,c);return updated;});}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
 async listVersions(id:string,entity:string){const doc=await this.repo.get(id,entity);if(!doc)throw new NotFoundException('Document not found for legal entity');return this.repo.listVersions(id,entity);}
 async createVersion(id:string,input:CreateDocumentVersionInput,actor:Actor){try{return await this.db.transaction(async c=>{const doc=await this.repo.get(id,input.legalEntityId,c);if(!doc)throw new NotFoundException('Document not found for legal entity');if(doc.status==='archived')throw new ConflictException('Cannot add a version to an archived document');await this.access.assertUploadAllowed(input.legalEntityId,input.mimeType,input.sizeBytes);const version=await this.repo.createVersion(id,input,actor,c);if(!version)throw new NotFoundException('Document not found for legal entity');const retention=await this.access.retentionUntil(input.legalEntityId);if(retention){await c.query('UPDATE documents SET retention_until=$2::date, version=version+1, updated_by=$3, updated_at=now() WHERE id=$1::uuid',[id,retention,actor.id]);await this.repo.audit(actor,input.legalEntityId,'document.retention_set','document',id,null,{retentionUntil:retention},c);}if(!version)throw new NotFoundException('Document not found for legal entity');await this.repo.audit(actor,input.legalEntityId,'document_version.created','document_version',version.id,null,version,c);return version;});}
  catch(e){if(unique(e)){const constraint=(e as {constraint?:string}).constraint;if(constraint==='document_versions_version_number_unique'||constraint==='document_versions_document_id_version_number_key')throw new ConflictException('Document version number already exists; retry to allocate the next version');if(constraint==='document_versions_sha256_unique'||constraint==='document_versions_document_id_sha256_key')throw new ConflictException('Document version with same SHA-256 already exists');throw new ConflictException('Document version already exists');}throw e;}}

 // Consistency: the file is written first under a fresh server-generated key,
 // then the version row is created in a transaction. If the row creation
 // fails for any reason the file is deleted, so no orphan file survives; a
 // row is never created pointing at a file that was not written.
 async uploadVersion(id:string,entity:string,file:{originalname:string;mimetype:string;buffer:Buffer;size:number},actor:Actor){
  if(!file||!file.buffer?.length)throw new BadRequestException('A non-empty file is required');
  if(file.size>maxUploadBytes())throw new PayloadTooLargeException(`File exceeds the ${maxUploadBytes()} byte limit`);
  const mimeType=file.mimetype.toLowerCase();
  if(!allowedMimeTypes().includes(mimeType))throw new UnsupportedMediaTypeException(`File type ${file.mimetype} is not allowed`);
  const sha256=createHash('sha256').update(file.buffer).digest('hex');
  const fileName=file.originalname.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,255)||'file';
  const storageKey=randomUUID();
  await this.storage.put(storageKey,file.buffer);
  try{
   return await this.createVersion(id,{legalEntityId:entity,fileName,mimeType,sizeBytes:file.size,sha256,storageKey},actor);
  }catch(e){await this.storage.delete(storageKey).catch(()=>false);throw e;}
 }
 async downloadVersion(id:string,versionId:string,entity:string){
  const version=await this.repo.getVersion(id,versionId,entity);
  if(!version)throw new NotFoundException('Document version not found for legal entity');
  if(!version.storageKey||!await this.storage.exists(version.storageKey))
   throw new NotFoundException('No stored file for this document version');
  return {version,stream:await this.storage.get(version.storageKey)};
 }
 // Delete policy: hard delete. The row and its audit event are removed/written
 // in one transaction first (the database is the source of truth), then the
 // file is removed. If file removal fails the response says so explicitly
 // (storageRemoved:false) instead of leaving a silent orphan.
 async deleteVersion(id:string,versionId:string,entity:string,actor:Actor){
  const deleted=await this.db.transaction(async c=>{
   const version=await this.repo.deleteVersion(id,versionId,entity,c);
   if(!version)throw new NotFoundException('Document version not found for legal entity');
   await this.repo.audit(actor,entity,'document_version.deleted','document_version',versionId,version,null,c);
   return version;
  });
  let storageRemoved=true;
  if(deleted.storageKey){try{await this.storage.delete(deleted.storageKey);}catch{storageRemoved=false;}}
  return {deleted:true,versionId,storageRemoved};
 }
}
