import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateUserProfileInput, UpdateUserProfileInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { UserProfilesRepository } from './user-profiles.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class UserProfilesService{
 constructor(private readonly repo:UserProfilesRepository,private readonly db:DatabaseService){}
 list(entity:string,search=''){return this.repo.list(entity,search);}
 async create(input:CreateUserProfileInput,actor:Actor){try{return await this.db.transaction(async c=>{const profile=await this.repo.create(input,actor,c);if(!profile)throw new BadRequestException('Employee scope does not belong to legal entity');await this.repo.audit(actor,input.legalEntityId,'user_profile.created',profile.id,null,profile,c);return profile;});}catch(e){if(unique(e))throw new ConflictException('User profile actor or employee already exists for legal entity');throw e;}}
 async update(id:string,input:UpdateUserProfileInput,actor:Actor){try{return await this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('User profile not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Employee scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'User profile version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'user_profile.updated',id,before,updated,c);return updated;});}catch(e){if(unique(e))throw new ConflictException('User profile employee already exists for legal entity');throw e;}}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
