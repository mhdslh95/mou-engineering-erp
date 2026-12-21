import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowService } from './workflow.service';
import { CreateTaskCommentDto, CreateWorkflowTaskDto, MarkNotificationReadDto, UpdateWorkflowTaskDto } from './workflow.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';
@ApiTags('workflow') @Controller() export class WorkflowController{
 constructor(private readonly service:WorkflowService){}
 @Get('tasks') list(@Query('legalEntityId') e?:string,@Query('status') status?:string,@Query('assigneeId') assigneeId?:string,@Query('projectId') projectId?:string){return this.service.list(legalEntityId(e),{status,assigneeId,projectId:optionalUuid(projectId,'projectId')});}
 @Post('tasks') @UseGuards(WriteAccessGuard) create(@Body() dto:CreateWorkflowTaskDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch('tasks/:id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateWorkflowTaskDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Get('tasks/:id/comments') comments(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listComments(id,legalEntityId(e));}
 @Post('tasks/:id/comments') @UseGuards(WriteAccessGuard) createComment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreateTaskCommentDto,@CurrentActor() actor:Actor){return this.service.createComment(id,dto.legalEntityId,dto.body,actor);}
 @Get('notifications') notifications(@Query('legalEntityId') e:string|undefined,@Query('unreadOnly') unreadOnly:string|undefined,@CurrentActor() actor:Actor){return this.service.notifications(legalEntityId(e),actor,unreadOnly==='true');}
 @Post('notifications/:id/read') @UseGuards(WriteAccessGuard) markRead(@Param('id',ParseUUIDPipe) id:string,@Body() dto:MarkNotificationReadDto,@CurrentActor() actor:Actor){return this.service.markNotificationRead(id,dto.legalEntityId,actor);}
}
