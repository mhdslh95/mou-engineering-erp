import type { OfflineOperationInput, OfflineOperationType } from '@mou/contracts';
const KEY = 'mou-erp-offline-queue-v1';
export function loadQueue(storage: Pick<Storage, 'getItem'> = localStorage): OfflineOperationInput[] {
  try { return JSON.parse(storage.getItem(KEY) ?? '[]') as OfflineOperationInput[]; } catch { return []; }
}
export function saveQueue(queue: OfflineOperationInput[], storage: Pick<Storage, 'setItem'> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(queue));
}
export function enqueue(type: OfflineOperationType, payload: Record<string, unknown>, baseVersion?: number): OfflineOperationInput {
  const operationId = crypto.randomUUID();
  const operation: OfflineOperationInput = {
    operationId, idempotencyKey: `web:${operationId}`, type, payload, baseVersion,
    clientCreatedAt: new Date().toISOString(),
  };
  saveQueue([...loadQueue(), operation]);
  return operation;
}
export function removeOperations(ids: string[]): OfflineOperationInput[] {
  const next = loadQueue().filter(op => !ids.includes(op.operationId));
  saveQueue(next);
  return next;
}
