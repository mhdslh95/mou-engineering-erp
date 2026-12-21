import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCostCenterInput, UpdateCostCenterInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { CostCentersRepository } from './cost-centers.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class CostCentersService{
 constructor(private readonly repo:CostCentersRepository,private readonly db:DatabaseService){}
 list(entity:string,search=''){return this.repo.list(entity,search);}
 async create(input:CreateCostCenterInput,actor:Actor){try{return await this.db.transaction(async c=>{const item=await this.repo.create(input,actor,c);if(!item)throw new BadRequestException('Project/department scope does not belong to legal entity');await this.repo.audit(actor,input.legalEntityId,'cost_center.created',item.id,null,item,c);return item;});}catch(e){if(unique(e))throw new ConflictException(`Cost center code already exists: ${input.code}`);throw e;}}
 async update(id:string,input:UpdateCostCenterInput,actor:Actor){try{return await this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Cost center not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Project/department scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'Cost center version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'cost_center.updated',id,before,updated,c);return updated;});}catch(e){if(unique(e))throw new ConflictException(`Cost center code already exists: ${input.code}`);throw e;}}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
