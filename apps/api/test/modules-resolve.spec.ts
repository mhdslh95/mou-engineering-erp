import { Test } from '@nestjs/testing';
import { DatabaseModule } from '../src/database/database.module';
import { DatabaseService } from '../src/database/database.service';
import { PurchaseOrderReceiptsModule } from '../src/purchase-order-receipts/purchase-order-receipts.module';
import { PurchaseOrderReceiptsService } from '../src/purchase-order-receipts/purchase-order-receipts.service';

describe('module dependency resolution', () => {
  it('resolves PurchaseOrderReceiptsService providers', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [DatabaseModule, PurchaseOrderReceiptsModule] })
      .overrideProvider(DatabaseService)
      .useValue({ query: async () => ({ rows: [] }), transaction: async (fn: (c: unknown) => unknown) => fn({ query: async () => ({ rows: [] }) }) })
      .compile();
    expect(moduleRef.get(PurchaseOrderReceiptsService)).toBeDefined();
  });
});
