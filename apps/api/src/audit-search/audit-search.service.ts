import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditSearchRepository } from './audit-search.repository';
@Injectable() export class AuditSearchService{
 constructor(private readonly repo:AuditSearchRepository){}
 audit(entity:string,filters:{entityType?:string;action?:string;actorId?:string}={}){return this.repo.audit(entity,filters);}
 search(entity:string,q=''){if(q.trim().length<2)throw new BadRequestException('Search query must be at least 2 characters');return this.repo.search(entity,q.trim());}
}
