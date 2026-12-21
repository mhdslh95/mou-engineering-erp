import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateBranchInput, CreateDepartmentInput, CreateLegalEntityInput, UpdateBranchInput, UpdateDepartmentInput, UpdateLegalEntityInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { OrganizationRepository } from './organization.repository';
import type { Actor } from '../common/actor';
@Injectable()
export class OrganizationService {
  constructor(private readonly repo: OrganizationRepository, private readonly db: DatabaseService) {}
  listLegalEntities(){return this.repo.listLegalEntities();}
  async getLegalEntity(id:string){const e=await this.repo.getLegalEntity(id);if(!e)throw new NotFoundException('Legal entity not found');return e;}
  createLegalEntity(input:CreateLegalEntityInput,actor:Actor){return this.db.transaction(async c=>{const e=await this.repo.createLegalEntity(input,c);await this.repo.audit(actor,e.id,'legal_entity.created','legal_entity',e.id,null,e,c);return e;});}
  updateLegalEntity(id:string,input:UpdateLegalEntityInput,actor:Actor){return this.db.transaction(async c=>{
    const before=await this.repo.getLegalEntity(id,c);if(!before)throw new NotFoundException('Legal entity not found');
    const updated=await this.repo.updateLegalEntity(id,{...before,...input},c);
    if(!updated)throw new ConflictException({message:'Legal entity version conflict',serverVersion:before.version,serverSnapshot:before});
    await this.repo.audit(actor,id,'legal_entity.updated','legal_entity',id,before,updated,c);return updated;});}
  archiveLegalEntity(id:string,expectedVersion:number,actor:Actor){return this.updateLegalEntity(id,{expectedVersion,status:'archived'},actor);}
  listBranches(entity:string){return this.repo.listBranches(entity);}
  createBranch(input:CreateBranchInput,actor:Actor){return this.db.transaction(async c=>{const b=await this.repo.createBranch(input,c);if(!b)throw new BadRequestException('Legal entity does not exist');await this.repo.audit(actor,input.legalEntityId,'branch.created','branch',b.id,null,b,c);return b;});}
  updateBranch(id:string,input:UpdateBranchInput,actor:Actor){return this.db.transaction(async c=>{
    const before=await this.repo.getBranch(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Branch not found for legal entity');
    const updated=await this.repo.updateBranch(id,{...before,...input},c);
    if(!updated)throw new ConflictException({message:'Branch version conflict',serverVersion:before.version,serverSnapshot:before});
    await this.repo.audit(actor,input.legalEntityId,'branch.updated','branch',id,before,updated,c);return updated;});}
  archiveBranch(id:string,legalEntityId:string,expectedVersion:number,actor:Actor){return this.updateBranch(id,{legalEntityId,expectedVersion,status:'archived'},actor);}
  listDepartments(entity:string){return this.repo.listDepartments(entity);}
  createDepartment(input:CreateDepartmentInput,actor:Actor){return this.db.transaction(async c=>{const d=await this.repo.createDepartment(input,actor,c);if(!d)throw new BadRequestException('Legal entity does not exist, or branch does not belong to legal entity');await this.repo.audit(actor,input.legalEntityId,'department.created','department',d.id,null,d,c);return d;});}
  updateDepartment(id:string,input:UpdateDepartmentInput,actor:Actor){return this.db.transaction(async c=>{
    const before=await this.repo.getDepartment(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Department not found for legal entity');
    const merged={...before,...input,branchId:input.branchId===undefined?before.branchId:input.branchId};
    const updated=await this.repo.updateDepartment(id,merged,actor,c);
    if(!updated)throw new ConflictException({message:'Department version conflict',serverVersion:before.version,serverSnapshot:before});
    await this.repo.audit(actor,input.legalEntityId,'department.updated','department',id,before,updated,c);return updated;});}
  archiveDepartment(id:string,legalEntityId:string,expectedVersion:number,actor:Actor){return this.updateDepartment(id,{legalEntityId,expectedVersion,status:'archived'},actor);}
}
