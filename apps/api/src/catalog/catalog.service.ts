import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCatalogItemInput, UpdateCatalogItemInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { CatalogRepository } from './catalog.repository';
import type { Actor } from '../common/actor';
import { csvCell } from '../common/csv';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class CatalogService{
 constructor(private readonly repo:CatalogRepository,private readonly db:DatabaseService){}
 list(entity:string,type?:string,search=''){if(type&&!['material','equipment_type','trade'].includes(type))throw new BadRequestException('itemType must be material, equipment_type, or trade');return this.repo.list(entity,type,search);}
 async exportCsv(entity:string,type:string|undefined,search:string,actor:Actor){if(type&&!['material','equipment_type','trade'].includes(type))throw new BadRequestException('itemType must be material, equipment_type, or trade');const [fetched,total]=await Promise.all([this.repo.list(entity,type,search,1001),this.repo.count(entity,type,search)]);const items=fetched.slice(0,1000);const truncated=total>1000;const lines=['id,item_type,code,name_ar,name_en,category,unit_id,specification,status',...items.map(r=>[r.id,r.itemType,r.code,r.nameAr,r.nameEn,r.category,r.unitId??'',r.specification??'',r.status].map(csvCell).join(','))];if(truncated)lines.push(csvCell(`# truncated: showing ${items.length} of ${total} rows`));await this.repo.audit(actor,entity,'catalog.exported',entity,null,{filters:{itemType:type??null,search},rowCount:items.length,truncated},undefined,'catalog_export');return{csv:lines.join('\r\n'),total,truncated,rowCount:items.length};}
 async create(input:CreateCatalogItemInput,actor:Actor){try{return await this.db.transaction(async c=>{const item=await this.repo.create(input,actor,c);if(!item)throw new BadRequestException('Legal entity does not exist, or unit does not exist/is archived');await this.repo.audit(actor,input.legalEntityId,'catalog_item.created',item.id,null,item,c);return item;});}
  catch(e){if(unique(e))throw new ConflictException(`Catalog code already exists for ${input.itemType}: ${input.code}`);throw e;}}
 update(id:string,input:UpdateCatalogItemInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Catalog item not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Catalog item version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'catalog_item.updated',id,before,updated,c);return updated;});}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
