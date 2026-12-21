import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

export interface QueryResult<T> { rows: T[]; rowCount: number; }
export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

@Injectable()
export class DatabaseService implements Queryable, OnModuleDestroy {
  private readonly pool: Pool | null;
  constructor() {
    this.pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;
  }
  get configured(): boolean { return this.pool !== null; }
  async query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
    if (!this.pool) throw new Error('DATABASE_URL is not configured');
    const result = await this.pool.query(text, params as never[]);
    return { rows: result.rows as T[], rowCount: result.rowCount ?? 0 };
  }
  async transaction<T>(work: (client: Queryable) => Promise<T>): Promise<T> {
    if (!this.pool) throw new Error('DATABASE_URL is not configured');
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const queryable: Queryable = {
        query: async <R = Record<string, unknown>>(text: string, params: unknown[] = []) => {
          const result = await client.query(text, params as never[]);
          return { rows: result.rows as R[], rowCount: result.rowCount ?? 0 };
        },
      };
      const value = await work(queryable);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  async onModuleDestroy(): Promise<void> { await this.pool?.end(); }
}
