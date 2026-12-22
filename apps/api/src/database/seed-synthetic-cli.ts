import { DatabaseService } from './database.service';
import { seedSynthetic } from './seed-synthetic';

/**
 * Runs the synthetic acceptance dataset against DATABASE_URL.
 * Local, staging and demo use only: it creates an entity whose code is SYN.
 */
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const db = new DatabaseService();
  const result = await seedSynthetic(db);
  console.log('Synthetic seed ready', {
    legalEntityId: result.legalEntityId,
    projects: result.projectIds.length,
    parties: result.partyIds.length,
    documentId: result.documentId,
    workflowId: result.workflowId,
  });
  await db.onModuleDestroy();
}

void main().catch((error: unknown) => {
  console.error('Synthetic seed failed', error);
  process.exit(1);
});
