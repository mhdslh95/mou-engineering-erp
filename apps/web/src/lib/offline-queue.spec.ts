import { enqueue, loadQueue, removeOperations } from './offline-queue';
describe('offline queue', () => {
  beforeEach(() => localStorage.clear());
  it('stores operation IDs and idempotency keys, then removes synced operations', () => {
    const op = enqueue('project.create', { code: 'P1' });
    expect(op.operationId).toBeTruthy();
    expect(op.idempotencyKey).toContain(op.operationId);
    expect(loadQueue()).toHaveLength(1);
    expect(removeOperations([op.operationId])).toHaveLength(0);
  });
});
