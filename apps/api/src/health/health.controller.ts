import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}
  @Get() health() { return { status: 'ok', databaseConfigured: this.db.configured, module: 'projects-sites' }; }
}
