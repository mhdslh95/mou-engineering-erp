import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateEmployeeInput, UpdateEmployeeInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { EmployeesRepository } from './employees.repository';
import type { Actor } from '../common/actor';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class EmployeesService{
 constructor(private readonly repo:EmployeesRepository,private readonly db:DatabaseService){}
 list(entity:string,search=''){return this.repo.list(entity,search);}
 async create(input:CreateEmployeeInput,actor:Actor){try{return await this.db.transaction(async c=>{const employee=await this.repo.create(input,actor,c);if(!employee)throw new BadRequestException('Employee branch/department scope does not belong to legal entity');await this.repo.audit(actor,input.legalEntityId,'employee.created',employee.id,null,employee,c);return employee;});}catch(e){if(unique(e))throw new ConflictException(`Employee code already exists: ${input.code}`);throw e;}}
 async update(id:string,input:UpdateEmployeeInput,actor:Actor){try{return await this.db.transaction(async c=>{const before=await this.repo.get(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Employee not found for legal entity');const updated=await this.repo.update(id,{...before,...input},actor,c);if(updated==='invalid-scope')throw new BadRequestException('Employee branch/department scope does not belong to legal entity');if(!updated)throw new ConflictException({message:'Employee version conflict',serverVersion:before.version,serverSnapshot:before});await this.repo.audit(actor,input.legalEntityId,'employee.updated',id,before,updated,c);return updated;});}catch(e){if(unique(e))throw new ConflictException(`Employee code already exists: ${input.code}`);throw e;}}
 archive(id:string,entity:string,version:number,actor:Actor){return this.update(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
}
