import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreatePartyContactInput, CreatePartyInput, UpdatePartyContactInput, UpdatePartyInput } from '@mou/contracts';
import { DatabaseService } from '../database/database.service';
import { PartiesRepository } from './parties.repository';
import type { Actor } from '../common/actor';
import { csvCell } from '../common/csv';
const unique=(e:unknown)=>typeof e==='object'&&e!==null&&'code'in e&&(e as {code?:string}).code==='23505';
@Injectable() export class PartiesService{
 constructor(private readonly repo:PartiesRepository,private readonly db:DatabaseService){}
 listParties(e:string,s=''){return this.repo.listParties(e,s);}
 async exportPartiesCsv(entity:string,search:string,actor:Actor){const [fetched,total]=await Promise.all([this.repo.listParties(entity,search,1001),this.repo.countParties(entity,search)]);const items=fetched.slice(0,1000);const truncated=total>1000;const lines=['id,code,party_type,name_ar,name_en,tax_id,roles,status',...items.map(r=>[r.id,r.code,r.partyType,r.nameAr,r.nameEn,r.taxId??'',r.roles.join('|'),r.status].map(csvCell).join(','))];if(truncated)lines.push(csvCell(`# truncated: showing ${items.length} of ${total} rows`));await this.repo.audit(actor,entity,'parties.exported','party_export',entity,null,{filters:{search},rowCount:items.length,truncated});return{csv:lines.join('\r\n'),total,truncated,rowCount:items.length};}
 async createParty(input:CreatePartyInput,actor:Actor){try{return await this.db.transaction(async c=>{const p=await this.repo.createParty(input,actor,c);if(!p)throw new BadRequestException('Legal entity does not exist');await this.repo.audit(actor,input.legalEntityId,'party.created','party',p.id,null,p,c);return p;});}
  catch(e){if(unique(e))throw new ConflictException(`Party code already exists: ${input.code}`);throw e;}}
 updateParty(id:string,input:UpdatePartyInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getParty(id,input.legalEntityId,c);if(!before)throw new NotFoundException('Party not found for legal entity');
  const updated=await this.repo.updateParty(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Party version conflict',serverVersion:before.version,serverSnapshot:before});
  await this.repo.audit(actor,input.legalEntityId,'party.updated','party',id,before,updated,c);return updated;});}
 archiveParty(id:string,entity:string,version:number,actor:Actor){return this.updateParty(id,{legalEntityId:entity,expectedVersion:version,status:'archived'},actor);}
 async listContacts(partyId:string,entity:string){const p=await this.repo.getParty(partyId,entity);if(!p)throw new NotFoundException('Party not found for legal entity');return this.repo.listContacts(partyId,entity);}
 createContact(input:CreatePartyContactInput,actor:Actor){return this.db.transaction(async c=>{const contact=await this.repo.createContact(input,actor,c);if(!contact)throw new BadRequestException('Party does not exist for legal entity');await this.repo.audit(actor,input.legalEntityId,'party_contact.created','party_contact',contact.id,null,contact,c);return contact;});}
 updateContact(id:string,input:UpdatePartyContactInput,actor:Actor){return this.db.transaction(async c=>{const before=await this.repo.getContact(id,input.partyId,input.legalEntityId,c);if(!before)throw new NotFoundException('Contact not found for party/legal entity');
  const updated=await this.repo.updateContact(id,{...before,...input},actor,c);if(!updated)throw new ConflictException({message:'Contact version conflict',serverVersion:before.version,serverSnapshot:before});
  await this.repo.audit(actor,input.legalEntityId,'party_contact.updated','party_contact',id,before,updated,c);return updated;});}
 archiveContact(id:string,partyId:string,entity:string,version:number,actor:Actor){return this.updateContact(id,{partyId,legalEntityId:entity,expectedVersion:version,status:'archived',isPrimary:false},actor);}
}
