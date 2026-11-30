import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';
import * as oracledb from 'oracledb';
import { mkdirSync, createReadStream, existsSync, statSync } from 'fs';
import { join, extname } from 'path';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const ALLOWED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/aac',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip', 'application/x-zip-compressed',
  'text/plain', 'text/csv',
]);
const MAX_SIZE = 100 * 1024 * 1024; // 100 MB local dev limit

@Injectable()
export class MediaService {
  private readonly storageDir: string;
  private readonly signSecret: string;
  private readonly signTtlSeconds: number;

  constructor(
    private readonly oracle: OracleService,
    config: ConfigService,
  ) {
    this.storageDir = config.get<string>('MEDIA_STORAGE_DIR', join(process.cwd(), 'storage', 'media'));
    this.signSecret =
      config.get<string>('MEDIA_URL_SECRET') ||
      config.get<string>('JWT_ACCESS_SECRET') ||
      'dev-media-secret';
    this.signTtlSeconds = Number(config.get<string>('MEDIA_URL_TTL_SECONDS') ?? 900);
    mkdirSync(this.storageDir, { recursive: true });
  }

  async upload(user: AuthUser, file: Express.Multer.File, purpose = 'GENERAL') {
    if (!file) throw new BadRequestException('No file provided');
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException(`File type ${file.mimetype} not allowed`);
    }
    if (file.size > MAX_SIZE) throw new BadRequestException('File too large');

    const ext = extname(file.originalname).toLowerCase().slice(0, 10) || this.extForMime(file.mimetype);
    const storedName = `${randomUUID()}${ext}`;
    const { writeFileSync } = await import('fs');
    writeFileSync(join(this.storageDir, storedName), file.buffer);

    const checksum = createHash('sha256').update(file.buffer).digest('hex');
    const id = await this.oracle.transaction(async (conn) => {
      const result = await conn.execute(
        `INSERT INTO media_files (id, owner_id, purpose, original_name, stored_name,
           mime_type, size_bytes, checksum_sha256, is_public, created_at, updated_at)
         VALUES (media_files_seq.NEXTVAL, :owner, :purpose, :orig, :stored,
           :mime, :fsize, :checksum, 0, SYSDATE, SYSDATE)
         RETURNING id INTO :newId`,
        {
          owner: user.id, purpose, orig: file.originalname.slice(0, 255), stored: storedName,
          mime: file.mimetype, fsize: file.size, checksum,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }, // BIND_OUT, NUMBER
        },
      );
      return result.outBinds.newId as number;
    });
    const url = `/api/media/${id}/content`;
    return { id, url, mimeType: file.mimetype, size: file.size };
  }

  /**
   * Issue a short-lived signed content URL for a media resource the requester
   * is allowed to see. Signature binds media id + expiry; verified in
   * verifySignature(). TTL defaults to 15 minutes.
   */
  async signUrl(mediaId: number, requester: AuthUser) {
    const meta = await this.getMeta(mediaId);
    if (!meta) throw new NotFoundException('Media not found');
    if (!(await this.canAccess(mediaId, meta, requester))) {
      throw new NotFoundException('Media not found');
    }
    const exp = Math.floor(Date.now() / 1000) + this.signTtlSeconds;
    const sig = this.computeSig(mediaId, exp);
    return {
      url: `/api/media/${mediaId}/content?exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  /** Verify a signed-URL credential. Returns true only for unexpired, untampered sigs. */
  verifySignature(mediaId: number, exp: unknown, sig: unknown): boolean {
    if (typeof exp !== 'string' && typeof exp !== 'number') return false;
    if (typeof sig !== 'string' || !/^\d+$/.test(String(exp))) return false;
    const expNum = Number(exp);
    if (!Number.isFinite(expNum) || expNum * 1000 < Date.now()) return false;
    const expected = this.computeSig(mediaId, expNum);
    const a = Buffer.from(String(sig));
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private computeSig(mediaId: number, exp: number): string {
    return createHmac('sha256', this.signSecret)
      .update(`media:${mediaId}:${exp}`)
      .digest('hex');
  }

  private async getMeta(mediaId: number) {
    const rows = await this.oracle.query<{
      stored_name: string; mime_type: string; owner_id: number; is_public: number; purpose: string;
    }>(
      `SELECT stored_name, mime_type, owner_id, is_public, purpose FROM media_files WHERE id = :id AND deleted_at IS NULL`,
      { id: mediaId },
    );
    return rows[0];
  }

  async getFileStream(mediaId: number, requester: AuthUser | undefined, signed = false) {
    const file = await this.getMeta(mediaId);
    if (!file) throw new NotFoundException('Media not found');
    if (!signed && !(await this.canAccess(mediaId, file, requester))) {
      throw new NotFoundException('Media not found');
    }
    const path = join(this.storageDir, file.stored_name);
    if (!existsSync(path)) throw new NotFoundException('File missing on disk');
    return { path, mimeType: file.mime_type, size: statSync(path).size };
  }

  /**
   * Media ACL:
   *  - owner or admin/super-admin → allow
   *  - is_public flag → allow
   *  - profile imagery (AVATAR/COVER/PROFILE) → allow any authenticated user
   *  - media attached to a PUBLIC post → allow
   *  - media attached to a message in a conversation the requester belongs to → allow
   *  - otherwise → deny (404 to avoid leaking existence)
   */
  private async canAccess(
    mediaId: number,
    file: { owner_id: number; is_public: number; purpose: string },
    requester?: AuthUser,
  ): Promise<boolean> {
    if (!requester) return false;
    if (file.is_public) return true;
    if (Number(file.owner_id) === requester.id) return true;
    if (requester.roles.includes('ADMIN') || requester.roles.includes('SUPER_ADMIN')) return true;
    const purpose = String(file.purpose).toUpperCase();
    if (purpose === 'AVATAR' || purpose === 'COVER' || purpose.startsWith('PROFILE')) return true;

    const viaPost = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM post_media pm
       JOIN posts p ON p.id = pm.post_id
       WHERE pm.media_id = :media_id AND p.is_deleted = 0 AND p.visibility = 'PUBLIC'`,
      { media_id: mediaId },
    );
    if (Number(viaPost[0]?.c ?? 0) > 0) return true;

    const viaChat = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM messages m
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
       WHERE m.media_id = :media_id AND cm.user_id = :user_id AND cm.deleted_at IS NULL`,
      { media_id: mediaId, user_id: requester.id },
    );
    return Number(viaChat[0]?.c ?? 0) > 0;
  }

  // ---------- Photo albums ----------
  private async ownedAlbum(user: AuthUser, albumId: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, owner_id, title, description, cover_media_id, privacy, sort_order,
              created_at, updated_at
       FROM albums WHERE id = :id AND deleted_at IS NULL`, { id: albumId });
    const a = rows[0];
    if (!a) throw new NotFoundException('Album not found');
    if (Number(a.owner_id) !== user.id) throw new BadRequestException('Not your album');
    return a;
  }

  async listAlbums(user: AuthUser) {
    return this.oracle.query(
      `SELECT a.id, a.title, a.description, a.cover_media_id AS coverMediaId,
              a.privacy, a.sort_order AS sortOrder, a.created_at AS createdAt,
              (SELECT COUNT(*) FROM album_photos ap WHERE ap.album_id = a.id) AS photoCount
       FROM albums a WHERE a.owner_id = :me AND a.deleted_at IS NULL
       ORDER BY a.sort_order, a.id`, { me: user.id });
  }

  async createAlbum(user: AuthUser, body: { title?: string; description?: string; privacy?: string; coverMediaId?: number }) {
    const title = (body.title ?? '').trim();
    if (!title) throw new BadRequestException('Album title is required');
    if (title.length > 120) throw new BadRequestException('Title too long');
    const privacy = ['PUBLIC', 'FRIENDS', 'ONLY_ME'].includes(String(body.privacy).toUpperCase())
      ? String(body.privacy).toUpperCase() : 'FRIENDS';
    const id = await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO albums (id, owner_id, title, description, cover_media_id, privacy, sort_order, created_at, updated_at)
         VALUES (albums_seq.NEXTVAL, :me, :title, :desc, :cover,
           (SELECT NVL(MAX(sort_order),0)+1 FROM albums WHERE owner_id = :me AND deleted_at IS NULL),
           :priv, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { me: user.id, title, desc: body.description?.slice(0, 500) ?? null,
          cover: body.coverMediaId ?? null, priv: privacy });
      const cur = await conn.execute<{ id: number }>(
        `SELECT albums_seq.CURRVAL AS id FROM dual`);
      return Number(cur.rows[0].id);
    });
    return { id };
  }

  async updateAlbum(user: AuthUser, albumId: number, body: { title?: string; description?: string; privacy?: string; coverMediaId?: number | null }) {
    await this.ownedAlbum(user, albumId);
    const sets: string[] = ['updated_at = SYSTIMESTAMP'];
    const binds: Record<string, unknown> = { id: albumId };
    if (body.title !== undefined) {
      const t = body.title.trim();
      if (!t || t.length > 120) throw new BadRequestException('Invalid title');
      sets.push('title = :title'); binds.title = t;
    }
    if (body.description !== undefined) { sets.push('description = :desc'); binds.desc = body.description?.slice(0, 500) ?? null; }
    if (body.privacy !== undefined) {
      const p = String(body.privacy).toUpperCase();
      if (!['PUBLIC', 'FRIENDS', 'ONLY_ME'].includes(p)) throw new BadRequestException('Invalid privacy');
      sets.push('privacy = :priv'); binds.priv = p;
    }
    if (body.coverMediaId !== undefined) { sets.push('cover_media_id = :cover'); binds.cover = body.coverMediaId; }
    await this.oracle.execute(`UPDATE albums SET ${sets.join(', ')} WHERE id = :id`, binds);
    return this.getAlbum(user, albumId);
  }

  async deleteAlbum(user: AuthUser, albumId: number) {
    await this.ownedAlbum(user, albumId);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(`DELETE FROM album_photos WHERE album_id = :id`, { id: albumId });
      await conn.execute(`UPDATE albums SET deleted_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP WHERE id = :id`, { id: albumId });
    });
    return { deleted: true };
  }

  async getAlbum(user: AuthUser, albumId: number) {
    const a = await this.ownedAlbum(user, albumId);
    const photos = await this.oracle.query(
      `SELECT ap.id AS photoId, ap.media_id AS mediaId, ap.sort_order AS sortOrder,
              mf.mime_type AS mimeType, mf.original_name AS originalName
       FROM album_photos ap JOIN media_files mf ON mf.id = ap.media_id
       WHERE ap.album_id = :id ORDER BY ap.sort_order, ap.id`, { id: albumId });
    return { ...a, photos };
  }

  async addAlbumPhotos(user: AuthUser, albumId: number, mediaIds: number[]) {
    await this.ownedAlbum(user, albumId);
    const ids = (Array.isArray(mediaIds) ? mediaIds : [mediaIds])
      .map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
    if (!ids.length) throw new BadRequestException('No media ids provided');
    const owned = await this.oracle.query<{ id: number; mime_type: string }>(
      `SELECT id, mime_type FROM media_files
       WHERE id IN (${ids.map((_, i) => `:${'m' + i}`).join(',')})
         AND owner_id = :me AND deleted_at IS NULL`,
      { me: user.id, ...Object.fromEntries(ids.map((v, i) => [`m${i}`, v])) });
    const images = owned.filter((r) => String(r.mime_type).startsWith('image/')).map((r) => Number(r.id));
    if (!images.length) throw new BadRequestException('No owned images found');
    let added = 0;
    for (const mid of images) {
      try {
        await this.oracle.execute(
          `INSERT INTO album_photos (id, album_id, media_id, sort_order, created_at)
           VALUES (album_photos_seq.NEXTVAL, :a, :m,
             (SELECT NVL(MAX(sort_order),0)+1 FROM album_photos WHERE album_id = :a), SYSTIMESTAMP)`,
          { a: albumId, m: mid });
        added++;
      } catch { /* duplicate (album_id, media_id) — skip */ }
    }
    return { added, skipped: ids.length - added };
  }

  async removeAlbumPhoto(user: AuthUser, albumId: number, photoId: number) {
    await this.ownedAlbum(user, albumId);
    const n = await this.oracle.execute(
      `DELETE FROM album_photos WHERE id = :p AND album_id = :a`, { p: photoId, a: albumId });
    return { deleted: n > 0 };
  }

  async reorderAlbumPhotos(user: AuthUser, albumId: number, orderedIds: number[]) {
    await this.ownedAlbum(user, albumId);
    const ids = (Array.isArray(orderedIds) ? orderedIds : []).map(Number).slice(0, 500);
    for (let i = 0; i < ids.length; i++) {
      await this.oracle.execute(
        `UPDATE album_photos SET sort_order = :o WHERE id = :p AND album_id = :a`,
        { o: i, p: ids[i], a: albumId });
    }
    return this.getAlbum(user, albumId);
  }

  private extForMime(mime: string): string {
    const map: Record<string, string> = {
      'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
      'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'application/pdf': '.pdf',
    };
    return map[mime] ?? '';
  }
}
