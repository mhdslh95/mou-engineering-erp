import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditSearchRepository } from './audit-search.repository';
@Injectable() export class AuditSearchService{
 constructor(private readonly repo:AuditSearchRepository){}
 audit(entity:string,filters:{entityType?:string;action?:string;actorId?:string;from?:string;to?:string;limit?:number;offset?:number}={}){for(const [label,value] of [['from',filters.from],['to',filters.to]] as const){if(value&&Number.isNaN(Date.parse(value)))throw new BadRequestException(`${label} must be a valid date`);}if(filters.from&&filters.to&&Date.parse(filters.from)>Date.parse(filters.to))throw new BadRequestException('from must be before to');return this.repo.audit(entity,filters);}
 async auditCsv(entity:string,filters:{entityType?:string;action?:string;actorId?:string;from?:string;to?:string}={}){this.audit(entity,filters);const rows=await this.repo.auditExport(entity,filters);const esc=(v:unknown)=>`"${String(v??'').replace(/"/g,'""')}"`;return['id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,created_at',...rows.map(r=>[r.id,r.legalEntityId??'',r.actorId,r.actorRole,r.action,r.entityType,r.entityId,r.createdAt].map(esc).join(','))].join('\n');}
 search(entity:string,q=''){if(q.trim().length<2)throw new BadRequestException('Search query must be at least 2 characters');return this.repo.search(entity,q.trim());}
}
