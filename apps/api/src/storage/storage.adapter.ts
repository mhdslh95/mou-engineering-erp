import { BadRequestException, Injectable } from '@nestjs/common';
import { createReadStream, existsSync, mkdirSync, statSync } from 'fs';
import { rm, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import type { Readable } from 'stream';

// Storage abstraction: the only implementation in this slice is local disk.
// A future S3-compatible adapter implements the same interface; no cloud
// provider, key or cost is introduced here.
export interface StorageStat { sizeBytes: number; }
export interface StorageAdapter {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<boolean>;
  exists(key: string): Promise<boolean>;
  stat(key: string): Promise<StorageStat | null>;
}

// Keys are server-generated UUIDs and nothing else. A client-supplied name or
// path is never used to reach the disk, and any key outside this pattern is
// rejected, which makes path traversal impossible by construction.
export const STORAGE_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function assertStorageKey(key: string): void {
  if (!STORAGE_KEY_PATTERN.test(key)) throw new BadRequestException('Invalid storage key');
}

export function storageRoot(env: NodeJS.ProcessEnv = process.env): string {
  const root = env.STORAGE_ROOT ?? './storage';
  if (!root.trim()) throw new Error('STORAGE_ROOT must not be empty');
  return resolve(root);
}

export function maxUploadBytes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.MAX_UPLOAD_BYTES;
  if (raw === undefined) return 25 * 1024 * 1024; // 25 MiB default
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0)
    throw new Error('MAX_UPLOAD_BYTES must be a positive integer number of bytes');
  return value;
}

const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
];
export function allowedMimeTypes(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.ALLOWED_UPLOAD_MIME_TYPES;
  if (!raw) return DEFAULT_ALLOWED_MIME_TYPES;
  const types = raw.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
  if (!types.length) throw new Error('ALLOWED_UPLOAD_MIME_TYPES must name at least one mime type');
  return types;
}

@Injectable()
export class LocalDiskStorageAdapter implements StorageAdapter {
  private readonly root: string;
  constructor() {
    this.root = storageRoot();
    try {
      mkdirSync(this.root, { recursive: true });
    } catch (error) {
      throw new Error(`STORAGE_ROOT is not usable (${this.root}): ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  private pathFor(key: string): string {
    assertStorageKey(key);
    return join(this.root, key);
  }
  async put(key: string, data: Buffer): Promise<void> {
    await writeFile(this.pathFor(key), data, { flag: 'wx' });
  }
  async get(key: string): Promise<Readable> {
    return createReadStream(this.pathFor(key));
  }
  async delete(key: string): Promise<boolean> {
    const path = this.pathFor(key);
    if (!existsSync(path)) return false;
    await rm(path);
    return true;
  }
  async exists(key: string): Promise<boolean> {
    return existsSync(this.pathFor(key));
  }
  async stat(key: string): Promise<StorageStat | null> {
    const path = this.pathFor(key);
    if (!existsSync(path)) return null;
    return { sizeBytes: statSync(path).size };
  }
}
