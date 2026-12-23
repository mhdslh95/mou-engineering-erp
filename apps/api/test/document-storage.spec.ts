import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { LocalDiskStorageAdapter, assertStorageKey, maxUploadBytes } from '../src/storage/storage.adapter';
import { DocumentsService } from '../src/documents/documents.service';

describe('LocalDiskStorageAdapter', () => {
  let root: string; let storage: LocalDiskStorageAdapter;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'mou-storage-'));
    process.env.STORAGE_ROOT = root;
    storage = new LocalDiskStorageAdapter();
  });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STORAGE_ROOT; });

  it('put/get/exists/stat/delete round-trip', async () => {
    const key = randomUUID();
    await storage.put(key, Buffer.from('hello'));
    expect(await storage.exists(key)).toBe(true);
    expect(await storage.stat(key)).toEqual({ sizeBytes: 5 });
    const chunks: Buffer[] = [];
    for await (const chunk of await storage.get(key)) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe('hello');
    expect(await storage.delete(key)).toBe(true);
    expect(await storage.exists(key)).toBe(false);
    expect(await storage.stat(key)).toBeNull();
  });

  it('rejects traversal and any non-UUID key', async () => {
    for (const bad of ['../etc/passwd', '..\\windows', '/etc/passwd', 'file.pdf', '', 'a/b']) {
      expect(() => assertStorageKey(bad)).toThrow();
      await expect(storage.put(bad, Buffer.from('x'))).rejects.toThrow();
      await expect(storage.delete(bad)).rejects.toThrow();
    }
  });

  it('validates MAX_UPLOAD_BYTES', () => {
    expect(maxUploadBytes({} as never)).toBe(25 * 1024 * 1024);
    expect(maxUploadBytes({ MAX_UPLOAD_BYTES: '1024' } as never)).toBe(1024);
    expect(() => maxUploadBytes({ MAX_UPLOAD_BYTES: '-1' } as never)).toThrow();
    expect(() => maxUploadBytes({ MAX_UPLOAD_BYTES: 'abc' } as never)).toThrow();
  });
});

describe('DocumentsService file versions', () => {
  const actor = { id: 'manager-1', role: 'viewer' } as never;
  const version = {
    id: 'v1', legalEntityId: 'e1', documentId: 'd1', versionNumber: 1, fileName: 'a.pdf',
    mimeType: 'application/pdf', sizeBytes: 3, sha256: 'x'.repeat(64), storageKey: randomUUID(),
    status: 'active', createdAt: '',
  };
  function service(overrides: Record<string, unknown> = {}) {
    const storage = {
      put: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockResolvedValue('stream'),
      delete: jest.fn().mockResolvedValue(true),
      exists: jest.fn().mockResolvedValue(true),
      stat: jest.fn(),
    };
    const repo = {
      getVersion: jest.fn().mockImplementation(async (_d: string, _v: string, entity: string) =>
        entity === 'e1' ? version : null),
      deleteVersion: jest.fn().mockResolvedValue(version),
      audit: jest.fn().mockResolvedValue(undefined),
    };
    const db = { transaction: jest.fn(async (fn: (c: unknown) => unknown) => fn({})) };
    const access = { assertUploadAllowed: jest.fn(), retentionUntil: jest.fn().mockResolvedValue(null) };
    const svc = new DocumentsService(repo as never, db as never, access as never, storage as never);
    return { svc, storage, repo, ...overrides };
  }

  it('upload hashes server-side, stores under a generated key, sanitizes the name', async () => {
    const { svc, storage } = service();
    const createVersion = jest.spyOn(svc, 'createVersion').mockResolvedValue(version as never);
    await svc.uploadVersion('d1', 'e1',
      { originalname: '../../evil/a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('abc'), size: 3 }, actor);
    const input = createVersion.mock.calls[0][1] as unknown as Record<string, unknown>;
    expect(input.fileName).toBe('a.pdf');
    expect(input.sha256).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(String(input.storageKey)).toMatch(/^[0-9a-f-]{36}$/);
    expect(storage.put).toHaveBeenCalledWith(input.storageKey, Buffer.from('abc'));
  });

  it('upload cleans the file up when row creation fails', async () => {
    const { svc, storage } = service();
    jest.spyOn(svc, 'createVersion').mockRejectedValue(new Error('db down'));
    await expect(svc.uploadVersion('d1', 'e1',
      { originalname: 'a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('abc'), size: 3 }, actor))
      .rejects.toThrow('db down');
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });

  it('rejects oversize (413) and disallowed type (415)', async () => {
    const { svc } = service();
    await expect(svc.uploadVersion('d1', 'e1',
      { originalname: 'a.exe', mimetype: 'application/x-msdownload', buffer: Buffer.from('abc'), size: 3 }, actor))
      .rejects.toMatchObject({ status: 415 });
    process.env.MAX_UPLOAD_BYTES = '2';
    try {
      await expect(svc.uploadVersion('d1', 'e1',
        { originalname: 'a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('abc'), size: 3 }, actor))
        .rejects.toMatchObject({ status: 413 });
    } finally { delete process.env.MAX_UPLOAD_BYTES; }
  });

  it('a user from another legal entity cannot download', async () => {
    const { svc } = service();
    await expect(svc.downloadVersion('d1', 'v1', 'other-entity')).rejects.toMatchObject({ status: 404 });
    await expect(svc.downloadVersion('d1', 'v1', 'e1')).resolves.toMatchObject({ version });
  });

  it('delete removes row, audits, and removes the file', async () => {
    const { svc, storage, repo } = service();
    await expect(svc.deleteVersion('d1', 'v1', 'e1', actor))
      .resolves.toEqual({ deleted: true, versionId: 'v1', storageRemoved: true });
    expect(repo.audit).toHaveBeenCalledWith(actor, 'e1', 'document_version.deleted', 'document_version', 'v1', version, null, expect.anything());
    expect(storage.delete).toHaveBeenCalledWith(version.storageKey);
  });
});
