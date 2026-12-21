import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCatalogItemInput, UpdateCatalogItemInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { CatalogRepository } from './catalog.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class CatalogService{
 constructor(private readonly repo:CatalogRepository,private readonly db:DatabaseService){}
 list(entity:string,type?:string,search=''){if(type&&!['material','equipment_type','trade'].includes(type))throw new BadRequestException('itemType must be material, equipment_type, or trade');return this.repo.list(entity,type,search);}
 async create(input:CreateCatalogItemInput,actor:Actor){try{return await this.db.transaction(async c=>{const item=await this.repo.create(input,actor,c);if(!item)throw new BadRequestException('Legal entity does not exist, or unit does not exist/is archived');await this.repo.audit(actor,input.legalEntityId,'catalog_item.created',item.id,null,item,c);return item;});}
  catch(e){if(unique(e))throw new ConflictException(`Catalog code already exists for ${input.itemType}: ${input.code}`);throw e;}}
 update(id:string,input:UpdateCatalogItemInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Catalog item not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Catalog item version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'catalog_item.updated',id,before,updated,c);return updated;});}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
