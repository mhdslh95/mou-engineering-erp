import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { DocumentAccessService } from './document-access.service';
import {
  CreateDocumentLinkDto, CreateDocumentShareDto, RedeemDocumentLinkDto, RevokeDocumentShareDto, UpsertDocumentPolicyDto,
} from './document-access.dto';
import { legalEntityId } from '../common/legal-entity-id';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';

@ApiTags('document-access')
@Controller()
export class DocumentAccessController {
  constructor(private readonly service: DocumentAccessService) {}

  @RequirePermission('documents.read') @Get('document-policies') @ApiQuery({ name: 'legalEntityId', required: true })
  policy(@Query('legalEntityId') entity?: string) {
    return this.service.getPolicy(legalEntityId(entity));
  }
  @RequirePermission('documents.write') @Put('document-policies')
  upsertPolicy(@Body() dto: UpsertDocumentPolicyDto, @CurrentActor() actor: Actor) {
    return this.service.upsertPolicy(dto, actor);
  }

  @RequirePermission('documents.read') @Get('documents/:id/shares') @ApiQuery({ name: 'legalEntityId', required: true })
  shares(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listShares(id, legalEntityId(entity));
  }
  @RequirePermission('documents.write') @Post('documents/:id/shares')
  createShare(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateDocumentShareDto, @CurrentActor() actor: Actor) {
    return this.service.createShare(id, dto, actor);
  }
  @RequirePermission('documents.write') @Post('document-shares/:id/revoke')
  revokeShare(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeDocumentShareDto, @CurrentActor() actor: Actor) {
    return this.service.revokeShare(id, dto.legalEntityId, actor);
  }

  @RequirePermission('documents.read') @Get('documents/:id/links') @ApiQuery({ name: 'legalEntityId', required: true })
  links(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listLinks(id, legalEntityId(entity));
  }
  @RequirePermission('documents.write') @Post('documents/:id/links')
  createLink(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateDocumentLinkDto, @CurrentActor() actor: Actor) {
    return this.service.createLink(id, dto, actor);
  }
  @RequirePermission('documents.write') @Post('document-links/:id/revoke')
  revokeLink(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeDocumentShareDto, @CurrentActor() actor: Actor) {
    return this.service.revokeLink(id, dto.legalEntityId, actor);
  }
  // Redeeming a temporary link is identity-only: the recipient holds a token, not a role in the entity.
  @RequirePermission('__identity__') @Post('document-links/redeem')
  redeem(@Body() dto: RedeemDocumentLinkDto, @CurrentActor() actor: Actor) {
    return this.service.redeemLink(dto.token, actor);
  }
}
