import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditSearchRepository } from './audit-search.repository';
import type { Actor } from '../common/actor';
type Filters={entityType?:string;action?:string;actorId?:string;from?:string;to?:string;limit?:number;offset?:number};
function validate(filters:Filters){for(const [label,value] of [['from',filters.from],['to',filters.to]] as const){if(value&&Number.isNaN(Date.parse(value)))throw new BadRequestException(`${label} must be a valid date`);}if(filters.from&&filters.to&&Date.parse(filters.from)>Date.parse(filters.to))throw new BadRequestException('from must be before to');}
export function csvCell(v:unknown){let text=String(v??'');if(/^[=+\-@\t\r]/.test(text))text=`'${text}`;return`"${text.replace(/"/g,'""')}"`;}
@Injectable() export class AuditSearchService{
 constructor(private readonly repo:AuditSearchRepository){}
 audit(entity:string,filters:Filters={}){validate(filters);return this.repo.audit(entity,filters);}
 async auditCsv(entity:string,filters:Filters={},actor?:Actor){validate(filters);const{items,total,truncated}=await this.repo.auditExport(entity,filters);const lines=['id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,created_at',...items.map(r=>[r.id,r.legalEntityId??'',r.actorId,r.actorRole,r.action,r.entityType,r.entityId,r.createdAt].map(csvCell).join(','))];if(truncated)lines.push(csvCell(`# truncated: showing ${items.length} of ${total} rows`));if(actor)await this.repo.recordExport(actor,entity,filters,items.length,truncated);return{csv:lines.join('\r\n'),total,truncated,rowCount:items.length};}
 search(entity:string,q=''){if(q.trim().length<2)throw new BadRequestException('Search query must be at least 2 characters');return this.repo.search(entity,q.trim());}
}
