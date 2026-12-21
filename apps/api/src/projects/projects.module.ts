import { Module } from '@nestjs/common';
import { ProjectsController } from './projects.controller';
import { ProjectsRepository } from './projects.repository';
import { ProjectsService } from './projects.service';
import { ProjectPlanController } from './project-plan.controller';
import { ProjectPlanService } from './project-plan.service';

@Module({
  controllers: [ProjectsController, ProjectPlanController],
  providers: [ProjectsRepository, ProjectsService, ProjectPlanService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
