import { BadRequestException, Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuditSearchService } from './audit-search.service';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
type Response={setHeader(name:string,value:string):void;send(body:string):void};
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('audit-search') @Controller() export class AuditSearchController{
 constructor(private readonly service:AuditSearchService){}
 @RequirePermission('audit.read') @Get('audit-events') audit(@Query('legalEntityId') e?:string,@Query('entityType') entityType?:string,@Query('action') action?:string,@Query('actorId') actorId?:string,@Query('from') from?:string,@Query('to') to?:string,@Query('limit') limit?:string,@Query('offset') offset?:string){const parse=(v:string|undefined,label:string)=>{if(v===undefined)return undefined;const n=Number(v);if(!Number.isInteger(n)||n<0)throw new BadRequestException(`${label} must be a non-negative integer`);return n;};return this.service.audit(legalEntityId(e),{entityType,action,actorId,from,to,limit:parse(limit,'limit'),offset:parse(offset,'offset')});}
 @RequirePermission('audit.read') @Header('Content-Type','text/csv; charset=utf-8') @Header('Content-Disposition','attachment; filename="audit-events.csv"') @Get('audit-events/export.csv') async auditCsv(@Query('legalEntityId') e?:string,@Query('entityType') entityType?:string,@Query('action') action?:string,@Query('actorId') actorId?:string,@Query('from') from?:string,@Query('to') to?:string,@CurrentActor() actor?:Actor,@Res() res?:Response){const result=await this.service.auditCsv(legalEntityId(e),{entityType,action,actorId,from,to},actor);res?.setHeader('X-Total-Count',String(result.total));res?.setHeader('X-Truncated',String(result.truncated));res?.send(result.csv);}
 @RequirePermission('master_data.read') @Get('search') search(@Query('legalEntityId') e?:string,@Query('q') q=''){return this.service.search(legalEntityId(e),q);}
}
