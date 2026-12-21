import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuditSearchService } from './audit-search.service';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('audit-search') @Controller() export class AuditSearchController{
 constructor(private readonly service:AuditSearchService){}
 @Get('audit-events') audit(@Query('legalEntityId') e?:string,@Query('entityType') entityType?:string,@Query('action') action?:string,@Query('actorId') actorId?:string){return this.service.audit(legalEntityId(e),{entityType,action,actorId});}
 @Get('search') search(@Query('legalEntityId') e?:string,@Query('q') q=''){return this.service.search(legalEntityId(e),q);}
}
