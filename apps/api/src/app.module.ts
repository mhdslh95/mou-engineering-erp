import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseService } from './database/database.service';
import { ProjectsController } from './projects/projects.controller';
import { ProjectsRepository } from './projects/projects.repository';
import { ProjectsService } from './projects/projects.service';
import { OfflineController } from './offline/offline.controller';
import { OfflineService } from './offline/offline.service';

@Controller('health')
class HealthController {
  constructor(private readonly db: DatabaseService) {}
  @Get() health() { return { status: 'ok', databaseConfigured: this.db.configured, module: 'projects-sites' }; }
}
@Module({
  controllers: [HealthController, ProjectsController, OfflineController],
  providers: [DatabaseService, ProjectsRepository, ProjectsService, OfflineService],
})
export class AppModule {}
