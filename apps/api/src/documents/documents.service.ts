import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateDocumentInput, CreateDocumentVersionInput, UpdateDocumentInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { DocumentsRepository } from './documents.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class DocumentsService{
 constructor(private readonly repo:DocumentsRepository,private readonly db:DatabaseService){}
 list(entity:string,search='',filters:{projectId?:string;siteId?:string;partyId?:string}={}){return this.repo.list(entity,search,filters);}
 async create(input:CreateDocumentInput,actor:Actor){try{return await this.db.transaction(async c=>{const doc=await this.repo.create(input,actor,c);if(!doc)throw new BadRequestException('Legal entity/project/site/party scope does not exist');await this.repo.audit(actor,input.legalEntityId,'document.created','document',doc.id,null,doc,c);return doc;});}
  catch(e){if(unique(e))throw new ConflictException(`Document reference code already exists: ${input.referenceCode}`);throw e;}}
 update(id:string,input:UpdateDocumentInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Document not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Document project/site/party scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'Document version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'document.updated','document',id,before,updated,c);return updated;});}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
 async listVersions(id:string,entity:string){const doc=await this.repo.get(id,entity);if(!doc)throw new NotFoundException('Document not found for legal entity');return this.repo.listVersions(id,entity);}
 async createVersion(id:string,input:CreateDocumentVersionInput,actor:Actor){try{return await this.db.transaction(async c=>{const doc=await this.repo.get(id,input.legalEntityId,c);if(!doc)throw new NotFoundException('Document not found for legal entity');if(doc.status==='archived')throw new ConflictException('Cannot add a version to an archived document');const version=await this.repo.createVersion(id,input,actor,c);if(!version)throw new NotFoundException('Document not found for legal entity');await this.repo.audit(actor,input.legalEntityId,'document_version.created','document_version',version.id,null,version,c);return version;});}
  catch(e){if(unique(e)){const detail=JSON.stringify(e);if(detail.includes('version_number'))throw new ConflictException('Document version number already exists; retry to allocate the next version');if(detail.includes('sha256'))throw new ConflictException('Document version with same SHA-256 already exists');throw new ConflictException('Document version already exists');}throw e;}}
}
