import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateRoleAssignmentInput, CreateRoleInput, PermissionKey, UpdateRoleInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { RolesRepository } from './roles.repository';
import type { Actor } from '../common/actor';
export const permissionKeys:PermissionKey[]=['projects.read','projects.write','documents.read','documents.write','tasks.read','tasks.write','master_data.read','master_data.write','employees.read','employees.write','audit.read','roles.manage'];
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class RolesService{
 constructor(private readonly repo:RolesRepository,private readonly db:DatabaseService){}
 list(entity:string){return this.repo.list(entity);}
 async create(input:CreateRoleInput,actor:Actor){try{return await this.db.transaction(async c=>{const role=await this.repo.create(input,actor,c);if(!role)throw new BadRequestException('Legal entity does not exist');await this.repo.audit(actor,input.legalEntityId,'role.created','role',role.id,null,role,c);return role;});}catch(e){if(unique(e))throw new ConflictException(`Role code already exists: ${input.code}`);throw e;}}
 async update(id:string,input:UpdateRoleInput,actor:Actor){try{return await this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Role not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Role version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'role.updated','role',id,before,updated,c);return updated;});}catch(e){if(unique(e))throw new ConflictException(`Role code already exists: ${input.code}`);throw e;}}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
 listAssignments(entity:string,actorId?:string){return this.repo.listAssignments(entity,actorId);}
 async createAssignment(input:CreateRoleAssignmentInput,actor:Actor){try{return await this.db.transaction(async c=>{const assignment=await this.repo.createAssignment(input,actor,c);if(!assignment)throw new BadRequestException('Role/project/site scope does not belong to legal entity or role is archived');await this.repo.audit(actor,input.legalEntityId,'role_assignment.created','role_assignment',assignment.id,null,assignment,c);return assignment;});}catch(e){if(unique(e))throw new ConflictException('Active role assignment already exists for actor and scope');throw e;}}
 archiveAssignment(id:string,entity:string,actor:Actor){return this.db.transaction(async c=>{const assignment=await this.repo.archiveAssignment(id,entity,c);if(!assignment)throw new NotFoundException('Role assignment not found for legal entity');await this.repo.audit(actor,entity,'role_assignment.archived','role_assignment',id,null,assignment,c);return assignment;});}
 async check(entity:string,actor:Actor,permission:string,projectId?:string,siteId?:string){if(!permissionKeys.includes(permission as PermissionKey))throw new BadRequestException('permission is invalid');const key=permission as PermissionKey;return{allowed:await this.repo.check(entity,actor.id,key,projectId,siteId),actorId:actor.id,permission:key};}
}
