import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../database/database.service';
import type { Actor } from '../common/actor';
import { parseCsv } from './csv';

export type ImportKind = 'parties' | 'catalog-items' | 'employees';
const MAX_BYTES = 1024 * 1024; const MAX_ROWS = 1000;
const SPECS: Record<ImportKind, { table: string; required: string[]; optional: string[]; enums: Record<string, string[]> }> = {
  parties: { table: 'parties', required: ['code', 'partyType', 'nameAr', 'nameEn', 'roles'], optional: ['taxId'], enums: { partyType: ['company', 'person'] } },
  'catalog-items': { table: 'catalog_items', required: ['itemType', 'code', 'nameAr', 'nameEn', 'category'], optional: ['specification'], enums: { itemType: ['material', 'equipment_type', 'trade'] } },
  employees: { table: 'employees', required: ['code', 'nameAr', 'nameEn'], optional: ['jobTitle', 'email', 'phone'], enums: {} },
};
const ROLES = ['client', 'consultant', 'contractor', 'subcontractor', 'supplier', 'partner', 'government', 'other'];

@Injectable() export class ImportsService {
  constructor(private readonly db: DatabaseService) {}
  private async analyze(kind: ImportKind, entity: string, csv: string) {
    if (Buffer.byteLength(csv, 'utf8') > MAX_BYTES) throw new PayloadTooLargeException(`CSV exceeds ${MAX_BYTES} bytes`);
    const spec = SPECS[kind]; const rows = parseCsv(csv);
    if (!rows.length) throw new BadRequestException('CSV is empty: a header row is required');
    const header = rows[0].cells.map(c => c.trim());
    const missing = spec.required.filter(f => !header.includes(f));
    if (missing.length) throw new BadRequestException(`Missing required columns: ${missing.join(', ')}`);
    const data = rows.slice(1);
    if (data.length > MAX_ROWS) throw new PayloadTooLargeException(`CSV exceeds ${MAX_ROWS} rows`);
    const { rows: existing } = await this.db.query<{ code: string }>(`SELECT code FROM ${spec.table} WHERE legal_entity_id=$1`, [entity]);
    const existingCodes = new Set(existing.map(r => r.code));
    const seen = new Set<string>(); const results: { line: number; ok: boolean; error?: string; values?: Record<string, string> }[] = [];
    for (const row of data) {
      const values: Record<string, string> = {};
      header.forEach((h, i) => { values[h] = (row.cells[i] ?? '').trim(); });
      let error: string | undefined;
      if (row.cells.length !== header.length) error = `Expected ${header.length} columns, got ${row.cells.length}`;
      for (const f of spec.required) if (!error && !values[f]) error = `Missing required field: ${f}`;
      for (const [f, allowed] of Object.entries(spec.enums)) if (!error && values[f] && !allowed.includes(values[f])) error = `Invalid ${f}: ${values[f]} (allowed: ${allowed.join(', ')})`;
      if (!error && kind === 'parties') {
        const roles = values.roles.split(';').map(r => r.trim()).filter(Boolean);
        if (!roles.length || roles.some(r => !ROLES.includes(r))) error = `Invalid roles: ${values.roles} (use ; between: ${ROLES.join(', ')})`;
      }
      if (!error && kind === 'employees' && values.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) error = `Invalid email: ${values.email}`;
      if (!error && seen.has(values.code)) error = `Duplicate code in file: ${values.code}`;
      if (!error && existingCodes.has(values.code)) error = `Code already exists: ${values.code}`;
      if (!error) seen.add(values.code);
      results.push({ line: row.line, ok: !error, error, values: error ? undefined : values });
    }
    return { kind, total: data.length, valid: results.filter(r => r.ok).length, invalid: results.filter(r => !r.ok).length,
      rows: results.map(r => ({ line: r.line, ok: r.ok, error: r.error ?? null })), validRows: results.filter(r => r.ok) };
  }
  async preview(kind: ImportKind, entity: string, csv: string) {
    const a = await this.analyze(kind, entity, csv);
    return { kind: a.kind, total: a.total, valid: a.valid, invalid: a.invalid, rows: a.rows };
  }
  async commit(kind: ImportKind, entity: string, csv: string, actor: Actor) {
    const a = await this.analyze(kind, entity, csv);
    const createdIds: string[] = [];
    await this.db.transaction(async (client) => {
      for (const r of a.validRows) {
        const v = r.values!; const id = randomUUID();
        if (kind === 'parties') {
          await client.query(`INSERT INTO parties(id,legal_entity_id,code,party_type,name_ar,name_en,tax_id,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,'active',$8,$8)`,
            [id, entity, v.code, v.partyType, v.nameAr, v.nameEn, v.taxId || null, actor.id]);
          for (const role of [...new Set(v.roles.split(';').map(s => s.trim()).filter(Boolean))])
            await client.query('INSERT INTO party_roles(party_id,role) VALUES($1,$2)', [id, role]);
        } else if (kind === 'catalog-items') {
          await client.query(`INSERT INTO catalog_items(id,legal_entity_id,item_type,code,name_ar,name_en,category,specification,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$9)`,
            [id, entity, v.itemType, v.code, v.nameAr, v.nameEn, v.category, v.specification || null, actor.id]);
        } else {
          await client.query(`INSERT INTO employees(id,legal_entity_id,code,name_ar,name_en,job_title,email,phone,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$9)`,
            [id, entity, v.code, v.nameAr, v.nameEn, v.jobTitle || null, v.email || null, v.phone || null, actor.id]);
        }
        createdIds.push(id);
      }
      await client.query(`INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,'import.committed','import',$5,NULL,$6)`,
        [randomUUID(), entity, actor.id, actor.role, randomUUID(), JSON.stringify({ kind, total: a.total, created: createdIds.length, rejected: a.invalid, createdIds })]);
    });
    return { kind, total: a.total, created: createdIds.length, rejected: a.invalid, createdIds, rows: a.rows };
  }
}
