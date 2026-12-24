import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowService } from './workflow.service';
import { CreateTaskCommentDto, CreateWorkflowTaskDto, MarkNotificationReadDto, UpdateWorkflowTaskDto } from './workflow.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';
@ApiTags('workflow') @Controller() export class WorkflowController{
 constructor(private readonly service:WorkflowService){}
 @RequirePermission('tasks.read') @Get('tasks') list(@Query('legalEntityId') e?:string,@Query('status') status?:string,@Query('assigneeId') assigneeId?:string,@Query('projectId') projectId?:string){return this.service.list(legalEntityId(e),{status,assigneeId,projectId:optionalUuid(projectId,'projectId')});}
 @RequirePermission('tasks.read') @Get('tasks/mine') mine(@Query('legalEntityId') e:string|undefined,@Query('status') status:string|undefined,@CurrentActor() actor:Actor){return this.service.list(legalEntityId(e),{status,assigneeId:actor.id});}
 @RequirePermission('tasks.write') @Post('tasks') create(@Body() dto:CreateWorkflowTaskDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('tasks.write') @Patch('tasks/:id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateWorkflowTaskDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('tasks.read') @Get('tasks/:id/comments') comments(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listComments(id,legalEntityId(e));}
 @RequirePermission('tasks.write') @Post('tasks/:id/comments') createComment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreateTaskCommentDto,@CurrentActor() actor:Actor){return this.service.createComment(id,dto.legalEntityId,dto.body,actor);}
 @RequirePermission('tasks.read') @Get('notifications') notifications(@Query('legalEntityId') e:string|undefined,@Query('unreadOnly') unreadOnly:string|undefined,@CurrentActor() actor:Actor){return this.service.notifications(legalEntityId(e),actor,unreadOnly==='true');}
 @RequirePermission('tasks.read') @Post('notifications/:id/read') markRead(@Param('id',ParseUUIDPipe) id:string,@Body() dto:MarkNotificationReadDto,@CurrentActor() actor:Actor){return this.service.markNotificationRead(id,dto.legalEntityId,actor);}
}
