import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const DOC_TYPES = ['ID', 'PASSPORT', 'VISA', 'CERTIFICATE', 'MEDICAL', 'EDUCATION', 'CONTRACT', 'OTHER'];

/**
 * Secure document vault — metadata + pointers to media_files owned by the user.
 * Files themselves stay behind the existing signed-media ACL; access to vault
 * entries is owner-only and every read is written to audit_logs.
 */
@Injectable()
export class DocumentsService {
  constructor(private readonly oracle: OracleService) {}

  async list(me: AuthUser) {
    return this.oracle.query(
      `SELECT d.id, d.title, d.doc_type AS docType, d.media_id AS mediaId,
              d.pinned, d.created_at AS createdAt, d.updated_at AS updatedAt,
              m.original_name AS fileName, m.mime_type AS mimeType, m.size_bytes AS sizeBytes
       FROM user_documents d JOIN media_files m ON m.id = d.media_id
       WHERE d.user_id = :u AND d.deleted_at IS NULL
       ORDER BY d.pinned DESC, d.created_at DESC FETCH FIRST 200 ROWS ONLY`,
      { u: me.id });
  }

  async add(me: AuthUser, dto: { title: string; docType?: string; mediaId: number; pinned?: boolean }) {
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const docType = DOC_TYPES.includes(dto.docType ?? '') ? dto.docType! : 'OTHER';
    // Media must exist and be owned by this user (or uploaded by them).
    const media = await this.oracle.query<{ id: number; owner_id: number }>(
      `SELECT id, owner_id FROM media_files WHERE id = :id AND deleted_at IS NULL`,
      { id: dto.mediaId });
    if (!media[0]) throw new NotFoundException('Media file not found');
    if (Number(media[0].owner_id) !== me.id) throw new BadRequestException('Media must be uploaded by you first');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO user_documents (id, user_id, title, doc_type, media_id, pinned, created_at)
         VALUES (user_documents_seq.NEXTVAL, :u, :t, :dt, :m, :p, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, t: dto.title.trim().slice(0, 300), dt: docType, m: dto.mediaId,
          p: dto.pinned ? 1 : 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      await conn.execute(
        `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, details, created_at)
         VALUES (audit_logs_seq.NEXTVAL, :actor, 'DOC_VAULT_ADD', 'user_document', :eid, :det, SYSTIMESTAMP)`,
        { actor: me.id, eid: r.outBinds.newId, det: `Added document "${dto.title.slice(0, 100)}" to vault` },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async remove(me: AuthUser, id: number) {
    const n = await this.oracle.execute(
      `UPDATE user_documents SET deleted_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
       WHERE id = :id AND user_id = :u`,
      { id, u: me.id });
    if (!n) throw new NotFoundException('Document not found');
    return { deleted: true };
  }

  /** Owner-only signed access: returns the media id; client fetches via /media/:id/sign. */
  async access(me: AuthUser, id: number) {
    const rows = await this.oracle.query<{ id: number; media_id: number; title: string }>(
      `SELECT id, media_id, title FROM user_documents WHERE id = :id AND user_id = :u AND deleted_at IS NULL`,
      { id, u: me.id });
    const doc = rows[0];
    if (!doc) throw new NotFoundException('Document not found');
    await this.oracle.execute(
      `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, details, created_at)
       VALUES (audit_logs_seq.NEXTVAL, :actor, 'DOC_VAULT_ACCESS', 'user_document', :eid, :det, SYSTIMESTAMP)`,
      { actor: me.id, eid: id, det: `Accessed vault document #${id}` });
    return { id: doc.id, mediaId: doc.media_id, title: doc.title };
  }
}
