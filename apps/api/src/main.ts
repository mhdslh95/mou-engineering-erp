import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';
import { ProjectPlanService } from './projects/project-plan.service';
import { ApprovalWorkflowService } from './workflow/approval.service';
import { isProductionLike } from './common/actor';
import { csrfSecret } from './common/cookies';

async function bootstrap(): Promise<void> {
  if (isProductionLike() && (!process.env.TOTP_ENCRYPTION_KEY || process.env.TOTP_ENCRYPTION_KEY === 'change-me-local-only'))
    throw new Error('TOTP_ENCRYPTION_KEY must be set to a real secret outside development/test');
  csrfSecret(); // fail fast outside development/test when CSRF_SECRET is missing/default
  const app = await NestFactory.create(AppModule);
  if (process.env.TRUST_PROXY === 'true') app.getHttpAdapter().getInstance().set('trust proxy', true);
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173', credentials: true, exposedHeaders: ['X-Total-Count', 'X-Truncated'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  if (!isProductionLike()) {
    const config = new DocumentBuilder().setTitle('MOu Engineering ERP API').setVersion('0.1.0').build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }
  const projectPlan = app.get(ProjectPlanService);
  const logger = new Logger('Bootstrap');
  const runAuthCleanup = () => app.get(AuthService).cleanupAuthTables()
    .catch((error: unknown) => logger.warn(`auth table cleanup failed: ${error instanceof Error ? error.message : String(error)}`));
  const cleanup = setInterval(() => { void runAuthCleanup(); }, 6 * 60 * 60 * 1000);
  cleanup.unref();
  const sweepParticipants = () => projectPlan.expireParticipants()
    .catch((error: unknown) => logger.warn(`participant expiry sweep failed: ${error instanceof Error ? error.message : String(error)}`));
  void sweepParticipants();
  const participantExpiry = setInterval(() => { void sweepParticipants(); }, 6 * 60 * 60 * 1000);
  participantExpiry.unref();
  const escalationMs = Number(process.env.ESCALATION_SWEEP_INTERVAL_MS ?? 3600000);
  const sweepEscalations = () => app.get(ApprovalWorkflowService).escalateOverdue()
    .catch((error: unknown) => logger.warn(`escalation sweep failed: ${error instanceof Error ? error.message : String(error)}`));
  void sweepEscalations();
  const escalationSweep = setInterval(() => { void sweepEscalations(); },
    Number.isFinite(escalationMs) && escalationMs > 0 ? escalationMs : 3600000);
  escalationSweep.unref();
  await app.listen(Number(process.env.API_PORT ?? 3000));
}
void bootstrap();
