import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class EntertainmentService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- short videos ----------
  async videoFeed(q?: { cursor?: number }) {
    return this.oracle.query(
      `SELECT v.id, v.title, v.description, v.media_id AS mediaId, v.thumbnail_media_id AS thumbnailMediaId,
              v.duration_sec AS durationSec, v.views, v.created_at AS createdAt,
              u.username, u.display_name AS uploaderName, u.avatar_url AS uploaderAvatar
       FROM videos v JOIN users u ON u.id = v.uploader_id
       WHERE v.status = 'READY' AND v.deleted_at IS NULL AND v.visibility = 'PUBLIC'
         AND (:cur IS NULL OR v.id < :cur)
       ORDER BY v.id DESC FETCH FIRST 30 ROWS ONLY`,
      { cur: q?.cursor ?? null });
  }

  async myVideos(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, title, description, media_id AS mediaId, thumbnail_media_id AS thumbnailMediaId,
              duration_sec AS durationSec, visibility, status, views, created_at AS createdAt
       FROM videos WHERE uploader_id = :u AND deleted_at IS NULL ORDER BY id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async registerVideo(me: AuthUser, dto: {
    title: string; description?: string; mediaId?: number; thumbnailMediaId?: number;
    durationSec?: number; visibility?: string;
  }) {
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const vis = ['PUBLIC', 'FOLLOWERS', 'PRIVATE'].includes(dto.visibility ?? '') ? dto.visibility! : 'PUBLIC';
    // status starts PROCESSING — becomes READY only after transcoding pipeline (Phase 2+)
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO videos (id, uploader_id, title, description, media_id, thumbnail_media_id,
           duration_sec, visibility, status, views, created_at)
         VALUES (videos_seq.NEXTVAL, :u, :t, :d, :m, :tm, :dur, :vis, 'PROCESSING', 0, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, t: dto.title.trim().slice(0, 300), d: dto.description ?? null,
          m: dto.mediaId ?? null, tm: dto.thumbnailMediaId ?? null, dur: dto.durationSec ?? null,
          vis,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PROCESSING', note: 'Video enters the feed once transcoding/processing completes.' };
  }

  async markVideoReady(me: AuthUser, id: number) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin/moderation only');
    const n = await this.oracle.execute(
      `UPDATE videos SET status = 'READY', updated_at = SYSTIMESTAMP WHERE id = :id AND status = 'PROCESSING'`,
      { id });
    if (!n) throw new NotFoundException('Video not found or already processed');
    return { id, status: 'READY' };
  }

  async deleteVideo(me: AuthUser, id: number) {
    const rows = await this.oracle.query<{ uploader_id: number }>(
      `SELECT uploader_id FROM videos WHERE id = :id AND deleted_at IS NULL`, { id });
    if (!rows[0]) throw new NotFoundException('Video not found');
    if (rows[0].uploader_id !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your video');
    await this.oracle.execute(`UPDATE videos SET deleted_at = SYSTIMESTAMP WHERE id = :id`, { id });
    return { deleted: true };
  }

  // ---------- podcasts ----------
  async listPodcasts() {
    return this.oracle.query(
      `SELECT p.id, p.title, p.description, p.cover_media_id AS coverMediaId, p.category,
              p.created_at AS createdAt, u.username, u.display_name AS creatorName,
              (SELECT COUNT(*) FROM podcast_episodes e WHERE e.podcast_id = p.id) AS episodeCount
       FROM podcasts p JOIN users u ON u.id = p.creator_id
       WHERE p.status = 'ACTIVE' ORDER BY p.id DESC FETCH FIRST 100 ROWS ONLY`);
  }

  async podcastDetail(id: number) {
    const rows = await this.oracle.query(
      `SELECT p.*, u.username, u.display_name AS creatorName FROM podcasts p
       JOIN users u ON u.id = p.creator_id WHERE p.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Podcast not found');
    const episodes = await this.oracle.query(
      `SELECT id, title, description, media_id AS mediaId, duration_sec AS durationSec,
              episode_no AS episodeNo, published_at AS publishedAt
       FROM podcast_episodes WHERE podcast_id = :id ORDER BY episode_no, id`,
      { id });
    return { ...(rows[0] as Record<string, unknown>), episodes };
  }

  async createPodcast(me: AuthUser, dto: { title: string; description?: string; category?: string; coverMediaId?: number }) {
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO podcasts (id, creator_id, title, description, cover_media_id, category, status, created_at)
         VALUES (podcasts_seq.NEXTVAL, :u, :t, :d, :cm, :cat, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, t: dto.title.trim().slice(0, 300), d: dto.description ?? null,
          cm: dto.coverMediaId ?? null, cat: dto.category ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async addEpisode(me: AuthUser, podcastId: number, dto: {
    title: string; description?: string; mediaId?: number; durationSec?: number; episodeNo?: number;
  }) {
    const pod = await this.oracle.query<{ creator_id: number }>(
      `SELECT creator_id FROM podcasts WHERE id = :id`, { id: podcastId });
    if (!pod[0]) throw new NotFoundException('Podcast not found');
    if (pod[0].creator_id !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your podcast');
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO podcast_episodes (id, podcast_id, title, description, media_id, duration_sec, episode_no, published_at)
         VALUES (podcast_episodes_seq.NEXTVAL, :pid, :t, :d, :m, :dur, :no, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          pid: podcastId, t: dto.title.trim().slice(0, 300), d: dto.description ?? null,
          m: dto.mediaId ?? null, dur: dto.durationSec ?? null, no: dto.episodeNo ?? 1,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  // ---------- live streams (provider-dependent — honest states) ----------
  async listLive() {
    return this.oracle.query(
      `SELECT s.id, s.title, s.status, s.viewer_count AS viewerCount,
              s.started_at AS startedAt, u.username, u.display_name AS broadcasterName
       FROM live_streams s JOIN users u ON u.id = s.broadcaster_id
       WHERE s.status IN ('SCHEDULED','LIVE') ORDER BY s.id DESC FETCH FIRST 50 ROWS ONLY`);
  }

  async scheduleStream(me: AuthUser, title: string) {
    if (!title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO live_streams (id, broadcaster_id, title, status, created_at)
         VALUES (live_streams_seq.NEXTVAL, :u, :t, 'SCHEDULED', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { u: me.id, t: title.trim().slice(0, 300),
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return {
      id, status: 'SCHEDULED',
      note: 'Going live requires a streaming provider (not yet configured). The stream stays scheduled until a provider is connected.',
    };
  }

  async myStreams(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, title, status, viewer_count AS viewerCount, provider,
              started_at AS startedAt, ended_at AS endedAt, created_at AS createdAt
       FROM live_streams WHERE broadcaster_id = :u ORDER BY id DESC FETCH FIRST 50 ROWS ONLY`,
      { u: me.id });
  }

  async endStream(me: AuthUser, id: number) {
    const rows = await this.oracle.query<{ broadcaster_id: number; status: string }>(
      `SELECT broadcaster_id, status FROM live_streams WHERE id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Stream not found');
    if (rows[0].broadcaster_id !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your stream');
    if (rows[0].status === 'ENDED') return { id, status: 'ENDED' };
    await this.oracle.execute(
      `UPDATE live_streams SET status = 'ENDED', ended_at = SYSTIMESTAMP WHERE id = :id`, { id });
    return { id, status: 'ENDED' };
  }
}
