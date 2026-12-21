import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateNumberingRuleInput, UpdateNumberingRuleInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { NumberingRepository } from './numbering.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class NumberingService{
 constructor(private readonly repo:NumberingRepository,private readonly db:DatabaseService){}
 list(entity:string){return this.repo.list(entity);}
 async create(input:CreateNumberingRuleInput,actor:Actor){try{return await this.db.transaction(async c=>{const rule=await this.repo.create(input,actor,c);if(!rule)throw new BadRequestException('Project scope does not belong to legal entity');await this.repo.audit(actor,input.legalEntityId,'numbering_rule.created',rule.id,null,rule,c);return rule;});}catch(e){if(unique(e))throw new ConflictException('Active numbering rule already exists for document type and scope');throw e;}}
 async update(id:string,input:UpdateNumberingRuleInput,actor:Actor){try{return await this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Numbering rule not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Project scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'Numbering rule version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'numbering_rule.updated',id,before,updated,c);return updated;});}catch(e){if(unique(e))throw new ConflictException('Active numbering rule already exists for document type and scope');throw e;}}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
 generate(id:string,entity:string,actor:Actor){return this.db.transaction(async c=>{const generated=await this.repo.generate(id,entity,c);if(!generated)throw new NotFoundException('Active numbering rule not found for legal entity');await this.repo.audit(actor,entity,'numbering_rule.generated',id,null,{value:generated.value,formatted:generated.formatted},c);return{ruleId:id,value:generated.value,formatted:generated.formatted};});}
}
