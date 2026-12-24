import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { DatabaseService, Queryable } from '../database/database.service';
import type { Actor } from '../common/actor';
import type { CreateDocumentLinkDto, CreateDocumentShareDto, UpsertDocumentPolicyDto } from './document-access.dto';

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
const dateOnly = (v: unknown) => (v == null ? null : iso(v).slice(0, 10));
// Touched to re-trigger CI on this branch.
const DEFAULT_MAX_UPLOAD_BYTES = 26214400; // 25 MiB when a legal entity has no policy
const MAX_LINK_DAYS = 30;

export interface DocumentShare {
  id: string; legalEntityId: string; documentId: string; granteeType: string; granteeId: string;
  permission: string; expiresAt: string | null; status: string; createdBy: string; createdAt: string;
  revokedBy: string | null; revokedAt: string | null;
}
export interface DocumentLink {
  id: string; legalEntityId: string; documentId: string; expiresAt: string;
  maxUses: number | null; uses: number; remainingUses: number | null; status: string; createdBy: string; createdAt: string; revokedAt: string | null;
}
export interface DocumentPolicy {
  id: string; legalEntityId: string; maxSizeBytes: number; allowedMimeTypes: string[];
  retentionDays: number | null; version: number; updatedAt: string;
}

@Injectable()
export class DocumentAccessService {
  constructor(private readonly db: DatabaseService) {}

  private mapShare(r: Row): DocumentShare {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), documentId: String(r.document_id),
      granteeType: String(r.grantee_type), granteeId: String(r.grantee_id), permission: String(r.permission),
      expiresAt: r.expires_at ? iso(r.expires_at) : null,
      status: r.expires_at && String(r.status) === 'active' && new Date(iso(r.expires_at)).getTime() <= Date.now()
        ? 'expired' : String(r.status),
      createdBy: String(r.created_by), createdAt: iso(r.created_at),
      revokedBy: r.revoked_by ? String(r.revoked_by) : null, revokedAt: r.revoked_at ? iso(r.revoked_at) : null,
    };
  }
  private mapLink(r: Row): DocumentLink {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), documentId: String(r.document_id),
      expiresAt: iso(r.expires_at), maxUses: r.max_uses == null ? null : Number(r.max_uses), uses: Number(r.uses),
      remainingUses: r.max_uses == null ? null : Math.max(0, Number(r.max_uses) - Number(r.uses)),
      status: String(r.status) === 'active' && new Date(iso(r.expires_at)).getTime() <= Date.now() ? 'expired'
        : String(r.status) === 'active' && r.max_uses != null && Number(r.uses) >= Number(r.max_uses) ? 'exhausted'
        : String(r.status),
      createdBy: String(r.created_by), createdAt: iso(r.created_at),
      revokedAt: r.revoked_at ? iso(r.revoked_at) : null,
    };
  }
  private mapPolicy(r: Row): DocumentPolicy {
    return {
      id: String(r.id), legalEntityId: String(r.legal_entity_id), maxSizeBytes: Number(r.max_size_bytes),
      allowedMimeTypes: String(r.allowed_mime_types).split(',').map((t) => t.trim()).filter(Boolean),
      retentionDays: r.retention_days == null ? null : Number(r.retention_days),
      version: Number(r.version), updatedAt: iso(r.updated_at),
    };
  }

  private async documentRow(documentId: string, entity: string, c?: Queryable) {
    const { rows } = await (c ?? this.db).query<Row>(
      'SELECT id,legal_entity_id,status FROM documents WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [documentId, entity]);
    if (!rows[0]) throw new NotFoundException('Document not found for legal entity');
    return rows[0];
  }

  private async audit(actor: Actor, entity: string, action: string, type: string, id: string, before: unknown, after: unknown, c: Queryable) {
    await c.query(
      `INSERT INTO audit_events(id,legal_entity_id,actor_id,actor_role,action,entity_type,entity_id,before_snapshot,after_snapshot)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), entity, actor.id, actor.role, action, type, id, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  }

  async getPolicy(entity: string): Promise<DocumentPolicy | null> {
    const { rows } = await this.db.query<Row>('SELECT * FROM document_policies WHERE legal_entity_id=$1::uuid', [entity]);
    return rows[0] ? this.mapPolicy(rows[0]) : null;
  }

  async upsertPolicy(input: UpsertDocumentPolicyDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>('SELECT * FROM document_policies WHERE legal_entity_id=$1::uuid', [input.legalEntityId]);
      const before = rows[0] ? this.mapPolicy(rows[0]) : null;
      const normalizedTypes = [...new Set(input.allowedMimeTypes.map((t) => t.trim().toLowerCase()).filter(Boolean))];
      if (normalizedTypes.some((t) => t.includes('*'))) {
        throw new BadRequestException('Wildcards are not allowed in the mime type list; name each type explicitly');
      }
      const mimeTypes = normalizedTypes.join(',');
      if (!mimeTypes) throw new BadRequestException('At least one allowed mime type is required');
      let id: string;
      if (before) {
        id = before.id;
        await c.query(
          `UPDATE document_policies SET max_size_bytes=$2, allowed_mime_types=$3, retention_days=$4::int,
             version=version+1, updated_by=$5, updated_at=now()
           WHERE id=$1::uuid`,
          [id, input.maxSizeBytes, mimeTypes, input.retentionDays ?? null, actor.id]);
      } else {
        id = randomUUID();
        await c.query(
          `INSERT INTO document_policies(id,legal_entity_id,max_size_bytes,allowed_mime_types,retention_days,created_by,updated_by)
           VALUES($1,$2,$3,$4,$5::int,$6,$6)`,
          [id, input.legalEntityId, input.maxSizeBytes, mimeTypes, input.retentionDays ?? null, actor.id]);
      }
      const after = await this.getPolicy(input.legalEntityId);
      await this.audit(actor, input.legalEntityId, before ? 'document_policy.updated' : 'document_policy.created', 'document_policy', id, before, after, c);
      return after;
    });
  }

  /** Upload gate for a new version: size ceiling and allowed mime types from the entity policy. */
  async assertUploadAllowed(entity: string, mimeType: string, sizeBytes: number): Promise<void> {
    const policy = await this.getPolicy(entity);
    const ceiling = policy ? policy.maxSizeBytes : DEFAULT_MAX_UPLOAD_BYTES;
    if (sizeBytes > ceiling) {
      throw new BadRequestException(`File exceeds the ${ceiling} byte limit for this legal entity`);
    }
    if (!policy) return;
    const normalized = mimeType.toLowerCase();
    if (!policy.allowedMimeTypes.includes(normalized)) {
      throw new BadRequestException(`File type ${mimeType} is not allowed for this legal entity`);
    }
  }

  /** Retention date for a new version, derived from the entity policy. */
  async retentionUntil(entity: string): Promise<string | null> {
    const policy = await this.getPolicy(entity);
    if (!policy || policy.retentionDays === null) return null;
    const date = new Date(Date.now() + policy.retentionDays * 86400000);
    const cairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
    return cairo.format(date);
  }

  /** Flips expired active shares to 'expired' so the unique index releases the slot. */
  async expireShares(entity: string): Promise<number> {
    const { rows } = await this.db.query<Row>(
      `UPDATE document_shares SET status='expired'
       WHERE legal_entity_id=$1::uuid AND status='active' AND expires_at IS NOT NULL AND expires_at <= now()
       RETURNING id`, [entity]);
    return rows.length;
  }

  async listShares(documentId: string, entity: string) {
    await this.documentRow(documentId, entity);
    await this.expireShares(entity);
    const { rows } = await this.db.query<Row>(
      'SELECT * FROM document_shares WHERE document_id=$1::uuid ORDER BY created_at DESC', [documentId]);
    return rows.map((r) => this.mapShare(r));
  }

  async createShare(documentId: string, input: CreateDocumentShareDto, actor: Actor) {
    return this.db.transaction(async (c) => {
      await this.documentRow(documentId, input.legalEntityId, c);
      if (input.granteeType === 'actor') {
        const { rows } = await c.query<Row>(
          "SELECT 1 AS ok FROM user_profiles WHERE actor_id=$1::text AND legal_entity_id=$2::uuid AND status='active'",
          [input.granteeId, input.legalEntityId]);
        if (!rows[0]) throw new BadRequestException('Grantee actor has no active profile in the legal entity');
      }
      if (input.granteeType === 'party') {
        const { rows } = await c.query<Row>(
          'SELECT 1 AS ok FROM parties WHERE id=$1::uuid AND legal_entity_id=$2::uuid', [input.granteeId, input.legalEntityId]);
        if (!rows[0]) throw new BadRequestException('Grantee party does not belong to legal entity');
      }
      const id = randomUUID();
      try {
        await c.query(
          `INSERT INTO document_shares(id,legal_entity_id,document_id,grantee_type,grantee_id,permission,expires_at,created_by)
           VALUES($1,$2::uuid,$3::uuid,$4,$5,$6,$7::timestamptz,$8)`,
          [id, input.legalEntityId, documentId, input.granteeType, input.granteeId, input.permission, input.expiresAt ?? null, actor.id]);
      } catch (error) {
        if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
          throw new ConflictException('An active share already grants that permission to this grantee');
        }
        throw error;
      }
      const { rows } = await c.query<Row>('SELECT * FROM document_shares WHERE id=$1::uuid', [id]);
      const created = this.mapShare(rows[0]);
      await this.audit(actor, input.legalEntityId, 'document_share.created', 'document_share', id, null, created, c);
      return created;
    });
  }

  async revokeShare(id: string, entity: string, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>('SELECT * FROM document_shares WHERE id=$1::uuid', [id]);
      if (!rows[0]) throw new NotFoundException('Document share not found');
      const before = this.mapShare(rows[0]);
      await this.documentRow(before.documentId, entity, c);
      if (before.status !== 'active') throw new ConflictException(`Document share is already ${before.status}`);
      await c.query(
        "UPDATE document_shares SET status='revoked', revoked_by=$2, revoked_at=now() WHERE id=$1::uuid", [id, actor.id]);
      const { rows: after } = await c.query<Row>('SELECT * FROM document_shares WHERE id=$1::uuid', [id]);
      const updated = this.mapShare(after[0]);
      await this.audit(actor, entity, 'document_share.revoked', 'document_share', id, before, updated, c);
      return updated;
    });
  }

  async listLinks(documentId: string, entity: string) {
    await this.documentRow(documentId, entity);
    const { rows } = await this.db.query<Row>(
      'SELECT * FROM document_access_links WHERE document_id=$1::uuid ORDER BY created_at DESC', [documentId]);
    return rows.map((r) => this.mapLink(r));
  }

  /** Creates a temporary link. The raw token is returned once; only its SHA-256 is stored. */
  async createLink(documentId: string, input: CreateDocumentLinkDto, actor: Actor) {
    const expiry = new Date(input.expiresAt).getTime();
    if (expiry <= Date.now()) throw new BadRequestException('Temporary link expiry must be in the future');
    if (expiry > Date.now() + MAX_LINK_DAYS * 86400000) {
      throw new BadRequestException(`Temporary link expiry cannot be more than ${MAX_LINK_DAYS} days away`);
    }
    return this.db.transaction(async (c) => {
      await this.documentRow(documentId, input.legalEntityId, c);
      const token = randomBytes(24).toString('hex');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const id = randomUUID();
      await c.query(
        `INSERT INTO document_access_links(id,legal_entity_id,document_id,token_hash,expires_at,max_uses,created_by)
         VALUES($1,$2::uuid,$3::uuid,$4,$5::timestamptz,$6::int,$7)`,
        [id, input.legalEntityId, documentId, tokenHash, input.expiresAt, input.maxUses ?? null, actor.id]);
      const { rows } = await c.query<Row>('SELECT * FROM document_access_links WHERE id=$1::uuid', [id]);
      const created = this.mapLink(rows[0]);
      await this.audit(actor, input.legalEntityId, 'document_link.created', 'document_link', id, null, created, c);
      return { ...created, token };
    });
  }

  async revokeLink(id: string, entity: string, actor: Actor) {
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>('SELECT * FROM document_access_links WHERE id=$1::uuid', [id]);
      if (!rows[0]) throw new NotFoundException('Document link not found');
      const before = this.mapLink(rows[0]);
      await this.documentRow(before.documentId, entity, c);
      if (before.status !== 'active') throw new ConflictException('Document link is already revoked');
      await c.query(
        "UPDATE document_access_links SET status='revoked', revoked_by=$2, revoked_at=now() WHERE id=$1::uuid", [id, actor.id]);
      const { rows: after } = await c.query<Row>('SELECT * FROM document_access_links WHERE id=$1::uuid', [id]);
      const updated = this.mapLink(after[0]);
      await this.audit(actor, entity, 'document_link.revoked', 'document_link', id, before, updated, c);
      return updated;
    });
  }

  /** Redeems a temporary link: atomic use counting, expiry, revocation and entity membership. */
  async redeemLink(token: string, actor: Actor) {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    return this.db.transaction(async (c) => {
      const { rows } = await c.query<Row>(
        `UPDATE document_access_links SET uses=uses+1
         WHERE token_hash=$1 AND status='active' AND expires_at > now() AND (max_uses IS NULL OR uses < max_uses)
         RETURNING *`, [tokenHash]);
      const link = rows[0] ? this.mapLink(rows[0]) : null;
      if (!link) {
        const { rows: existing } = await c.query<Row>('SELECT id,status,expires_at,max_uses,uses FROM document_access_links WHERE token_hash=$1', [tokenHash]);
        if (!existing[0]) throw new NotFoundException('Link is not valid');
        if (String(existing[0].status) !== 'active') throw new ForbiddenException('Link has been revoked');
        if (new Date(iso(existing[0].expires_at)).getTime() <= Date.now()) throw new ForbiddenException('Link has expired');
        throw new ForbiddenException('Link has reached its use limit');
      }
      const { rows: docRows } = await c.query<Row>(
        `SELECT id,legal_entity_id,project_id,site_id,party_id,document_type,title_ar,title_en,reference_code,status,retention_until
         FROM documents WHERE id=$1::uuid`, [link.documentId]);
      const doc = docRows[0];
      if (!doc || String(doc.status) === 'archived') throw new NotFoundException('Document is not available');
      const { rows: memberships } = await c.query<Row>(
        "SELECT EXISTS(SELECT 1 FROM user_profiles WHERE legal_entity_id=$2::uuid AND actor_id=$1::text AND status='active') AS member",
        [actor.id, link.legalEntityId]);
      const scope = memberships[0] ?? {};
      if (!scope.member) {
        throw new ForbiddenException('Actor does not belong to the document legal entity');
      }
      await this.audit(actor, link.legalEntityId, 'document_link.redeemed', 'document_link', link.id, null, { uses: link.uses }, c);
      return {
        documentId: link.documentId, legalEntityId: link.legalEntityId,
        titleAr: doc.title_ar ? String(doc.title_ar) : null, titleEn: doc.title_en ? String(doc.title_en) : null,
        documentType: doc.document_type ? String(doc.document_type) : null,
        referenceCode: doc.reference_code ? String(doc.reference_code) : null,
        retentionUntil: dateOnly(doc.retention_until), uses: link.uses, maxUses: link.maxUses, expiresAt: link.expiresAt,
      };
    });
  }
}
