import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/imports/csv';
import { ImportsService } from '../src/imports/imports.service';

describe('csv parser', () => {
  it('handles quotes, commas and newlines inside fields, and a broken row', () => {
    const rows = parseCsv('a,b\n"x,y","line1\nline2"\nonly-one\n"say ""hi""",z');
    expect(rows[1].cells).toEqual(['x,y', 'line1\nline2']);
    expect(rows[2].cells).toEqual(['only-one']);
    expect(rows[3].cells).toEqual(['say "hi"', 'z']);
  });
});

function fakeDb(existing: string[] = []) {
  const inserts: string[] = [];
  return { inserts,
    query: async (sql: string) => sql.startsWith('SELECT code') ? { rows: existing.map(code => ({ code })) } : { rows: [] },
    transaction: async (work: (c: unknown) => Promise<void>) => work({ query: async (sql: string) => { inserts.push(sql); return { rows: [] }; } }),
  };
}
const entity = '11111111-1111-4111-8111-111111111111';
const actor = { id: 'actor-1', role: 'admin' };

describe('csv import', () => {
  it('preview flags missing, duplicate and existing rows', async () => {
    const svc = new ImportsService(fakeDb(['P-1']) as never);
    const csv = ['code,partyType,nameAr,nameEn,roles', 'P-1,company,أ,A,client', 'P-2,company,ب,B,client', 'P-2,company,ج,C,client', ',company,د,D,client'].join('\n');
    const r = await svc.preview('parties', entity, csv);
    expect(r.total).toBe(4); expect(r.valid).toBe(1); expect(r.invalid).toBe(3);
    expect(r.rows[0].error).toMatch(/already exists/);
    expect(r.rows[2].error).toMatch(/Duplicate/);
  });
  it('commit saves valid rows only and audits once', async () => {
    const db = fakeDb(); const svc = new ImportsService(db as never);
    const csv = ['code,nameAr,nameEn,email', 'E-1,أ,A,a@b.co', 'E-2,ب,B,not-an-email'].join('\n');
    const r = await svc.commit('employees', entity, csv, actor);
    expect(r.created).toBe(1); expect(r.rejected).toBe(1);
    expect(db.inserts.filter(s => s.includes('audit_events'))).toHaveLength(1);
  });
  it('rejects oversize csv', async () => {
    const svc = new ImportsService(fakeDb() as never);
    await expect(svc.preview('employees', entity, 'code,nameAr,nameEn\n' + 'x'.repeat(1100000))).rejects.toThrow(/exceeds/);
  });
});
