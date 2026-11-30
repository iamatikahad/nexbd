import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CreateCommentDto, CreatePostDto, CreateStoryDto } from './dto/social.dto';

const POST_SELECT = `
  SELECT p.id, p.author_id, p.text_content, p.post_type, p.visibility,
         p.like_count, p.comment_count, p.share_count, p.created_at, p.updated_at,
         p.is_pinned, p.is_archived,
         u.username AS author_username, u.display_name AS author_name, u.avatar_url AS author_avatar,
         (SELECT LISTAGG(pm.media_id, ',') WITHIN GROUP (ORDER BY pm.position)
          FROM post_media pm WHERE pm.post_id = p.id) AS media_ids,
         (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = :viewer) AS liked_by_me,
         (SELECT COUNT(*) FROM saved_posts sp WHERE sp.post_id = p.id AND sp.user_id = :viewer) AS saved_by_me,
         (SELECT pr.reaction FROM post_reactions pr WHERE pr.post_id = p.id AND pr.user_id = :viewer
          FETCH FIRST 1 ROWS ONLY) AS my_reaction
  FROM posts p JOIN users u ON u.id = p.author_id`;

@Injectable()
export class SocialService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- posts ----------

  async createPost(me: AuthUser, dto: CreatePostDto) {
    if (!dto.text?.trim() && (!dto.mediaIds || dto.mediaIds.length === 0)) {
      throw new BadRequestException('Post needs text or media');
    }
    const postType = dto.postType ?? (dto.mediaIds?.length ? 'PHOTO' : 'TEXT');
    const mentionedIds: number[] = [];

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO posts (id, author_id, text_content, post_type, visibility, created_at, updated_at)
         VALUES (posts_seq.NEXTVAL, :author, :text, :ptype, :vis, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          author: me.id, text: dto.text ?? null, ptype: postType,
          vis: dto.visibility ?? 'PUBLIC',
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const postId = r.outBinds.newId as number;

      // extract hashtags #tag
      const tags = [...new Set([...(dto.text ?? '').matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase()))];
      for (const [i, mediaId] of (dto.mediaIds ?? []).entries()) {
        await conn.execute(
          `INSERT INTO post_media (id, post_id, media_id, position, created_at)
           VALUES (post_media_seq.NEXTVAL, :pid, :mid, :pos, SYSTIMESTAMP)`,
          { pid: postId, mid: mediaId, pos: i },
        );
      }
      for (const tag of tags.slice(0, 30)) {
        // MERGE does not support RETURNING in Oracle — select-then-upsert instead
        const existing = await conn.execute<{ id: number }>(
          `SELECT id FROM hashtags WHERE tag = :tag`,
          { tag },
          { outFormat: oracledb.OUT_FORMAT_OBJECT },
        );
        let hid: number;
        if (existing.rows?.[0]) {
          hid = existing.rows[0].id as number;
          await conn.execute(`UPDATE hashtags SET usage_count = usage_count + 1 WHERE id = :hid`, { hid });
        } else {
          const ins = await conn.execute(
            `INSERT INTO hashtags (id, tag, usage_count, created_at)
             VALUES (hashtags_seq.NEXTVAL, :tag, 1, SYSTIMESTAMP)
             RETURNING id INTO :newId`,
            { tag, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
          );
          hid = ins.outBinds.newId as number;
        }
        await conn.execute(
          `INSERT INTO post_hashtags (id, post_id, hashtag_id, created_at)
           VALUES (post_hashtags_seq.NEXTVAL, :pid, :hid, SYSTIMESTAMP)`,
          { pid: postId, hid },
        );
      }

      // extract @username mentions → post_mentions + notification
      const mentions = [...new Set([...(dto.text ?? '').matchAll(/@([A-Za-z0-9_]{3,30})/g)].map((m) => m[1]))]
        .filter((u) => u.toLowerCase() !== (me as unknown as { username?: string }).username?.toLowerCase());
      for (const uname of mentions.slice(0, 10)) {
        const urows = await conn.execute<{ id: number }>(
          `SELECT id FROM users WHERE LOWER(username) = LOWER(:u) AND deleted_at IS NULL`,
          { u: uname },
          { outFormat: oracledb.OUT_FORMAT_OBJECT },
        );
        const uid = urows.rows?.[0]?.id as number | undefined;
        if (!uid) continue;
        await conn.execute(
          `MERGE INTO post_mentions m
           USING (SELECT :pid AS post_id, :tuid AS mentioned_user_id FROM dual) s
           ON (m.post_id = s.post_id AND m.mentioned_user_id = s.mentioned_user_id)
           WHEN NOT MATCHED THEN INSERT (id, post_id, mentioned_user_id, created_at)
                VALUES (post_mentions_seq.NEXTVAL, :pid, :tuid, SYSTIMESTAMP)`,
          { pid: postId, tuid: uid },
        );
        mentionedIds.push(uid);
      }
      return postId;
    });
    for (const uid of mentionedIds) {
      this.notifications.create(uid, 'SOCIAL', 'You were mentioned',
        'Someone mentioned you in a post', `/moments?post=${id}`).catch(() => undefined);
    }
    return this.getPost(id, me.id);
  }

  async getPost(postId: number, viewerId: number) {
    const rows = await this.oracle.query(
      `${POST_SELECT} WHERE p.id = :id AND p.is_deleted = 0`,
      { id: postId, viewer: viewerId },
    );
    const post = rows[0] as Record<string, unknown> | undefined;
    if (!post) throw new NotFoundException('Post not found');
    if (!(await this.canView(post, viewerId))) throw new NotFoundException('Post not found');
    return post;
  }

  /** Feed: posts from self + followees + public posts, newest first */
  async feed(me: AuthUser, cursor?: number, limit = 20) {
    const lim = Math.min(Math.max(limit, 1), 50);
    return this.oracle.query(
      `${POST_SELECT}
       WHERE p.is_deleted = 0 AND p.id < NVL(:cursor, 999999999999)
         AND p.author_id NOT IN (
           SELECT snoozed_user_id FROM snoozed_users
           WHERE user_id = :me AND until_at > SYSTIMESTAMP)
         AND (p.visibility = 'PUBLIC'
              OR p.author_id = :me
              OR (p.visibility = 'FRIENDS' AND (
                    p.author_id IN (SELECT friend_id FROM friendships WHERE user_id = :me AND status='ACCEPTED' AND deleted_at IS NULL)
                    OR p.author_id IN (SELECT user_id FROM friendships WHERE friend_id = :me AND status='ACCEPTED' AND deleted_at IS NULL))))
       ORDER BY p.id DESC
       FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, viewer: me.id, cursor: cursor ?? null, lim },
    );
  }

  async userPosts(me: AuthUser, targetUserId: number, limit = 20) {
    const lim = Math.min(Math.max(limit, 1), 50);
    const target = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE id = :id AND deleted_at IS NULL`,
      { id: targetUserId },
    );
    if (!target[0]) throw new NotFoundException('User not found');
    return this.oracle.query(
      `${POST_SELECT}
       WHERE p.author_id = :target AND p.is_deleted = 0 AND p.is_archived = 0
         AND (p.visibility = 'PUBLIC' OR :viewer = :target OR p.author_id = :viewer
              OR (p.visibility = 'FRIENDS' AND :viewer IN (
                    SELECT friend_id FROM friendships WHERE user_id = :target AND status='ACCEPTED' AND deleted_at IS NULL
                    UNION SELECT user_id FROM friendships WHERE friend_id = :target AND status='ACCEPTED' AND deleted_at IS NULL)))
       ORDER BY p.is_pinned DESC, p.id DESC FETCH FIRST :lim ROWS ONLY`,
      { target: targetUserId, viewer: me.id, lim },
    );
  }

  async deletePost(me: AuthUser, postId: number) {
    const post = await this.oracle.query<{ author_id: number }>(
      `SELECT author_id FROM posts WHERE id = :id AND is_deleted = 0`,
      { id: postId },
    );
    if (!post[0]) throw new NotFoundException('Post not found');
    if (post[0].author_id !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your post');
    }
    await this.oracle.execute(
      `UPDATE posts SET is_deleted = 1, deleted_at = SYSTIMESTAMP WHERE id = :id`,
      { id: postId },
    );
    return { deleted: true };
  }

  private async canView(post: Record<string, unknown>, viewerId: number): Promise<boolean> {
    if (post.author_id === viewerId) return true;
    if (post.visibility === 'PUBLIC') return true;
    if (post.visibility === 'PRIVATE') return false;
    // FRIENDS
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM friendships
       WHERE status = 'ACCEPTED' AND deleted_at IS NULL
         AND ((user_id = :viewer AND friend_id = :author) OR (user_id = :author AND friend_id = :viewer))`,
      { viewer: viewerId, author: post.author_id },
    );
    return rows[0].c > 0;
  }

  // ---------- likes ----------

  async toggleLike(me: AuthUser, postId: number) {
    await this.getPost(postId, me.id);
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM post_likes WHERE post_id = :p AND user_id = :u`,
      { p: postId, u: me.id },
    );
    if (existing[0]) {
      await this.oracle.transaction(async (conn) => {
        await conn.execute(`DELETE FROM post_likes WHERE id = :id`, { id: existing[0].id });
        await conn.execute(
          `UPDATE posts SET like_count = GREATEST(like_count - 1, 0) WHERE id = :id`,
          { id: postId },
        );
      });
      return { liked: false };
    }
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO post_likes (id, post_id, user_id, created_at)
         VALUES (post_likes_seq.NEXTVAL, :p, :u, SYSTIMESTAMP)`,
        { p: postId, u: me.id },
      );
      await conn.execute(`UPDATE posts SET like_count = like_count + 1 WHERE id = :id`, { id: postId });
    });
    return { liked: true };
  }

  // ---------- comments ----------

  async listComments(postId: number, viewerId: number, limit = 50) {
    await this.getPost(postId, viewerId);
    return this.oracle.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.text_content, c.created_at,
              u.username, u.display_name, u.avatar_url
       FROM post_comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = :p AND c.is_deleted = 0
       ORDER BY c.id DESC FETCH FIRST :lim ROWS ONLY`,
      { p: postId, lim: Math.min(limit, 100) },
    );
  }

  async addComment(me: AuthUser, postId: number, dto: CreateCommentDto) {
    await this.getPost(postId, me.id);
    if (dto.parentId) {
      const parent = await this.oracle.query<{ id: number }>(
        `SELECT id FROM post_comments WHERE id = :id AND post_id = :p AND is_deleted = 0`,
        { id: dto.parentId, p: postId },
      );
      if (!parent[0]) throw new BadRequestException('Parent comment not found');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO post_comments (id, post_id, user_id, parent_id, text_content, created_at)
         VALUES (post_comments_seq.NEXTVAL, :p, :u, :parent, :text, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          p: postId, u: me.id, parent: dto.parentId ?? null, text: dto.text,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      await conn.execute(
        `UPDATE posts SET comment_count = comment_count + 1 WHERE id = :id`,
        { id: postId },
      );
      return r.outBinds.newId as number;
    });
    const rows = await this.oracle.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.text_content, c.created_at,
              u.username, u.display_name, u.avatar_url
       FROM post_comments c JOIN users u ON u.id = c.user_id WHERE c.id = :id`,
      { id },
    );
    return rows[0];
  }

  async deleteComment(me: AuthUser, commentId: number) {
    const rows = await this.oracle.query<{ id: number; user_id: number; post_id: number }>(
      `SELECT id, user_id, post_id FROM post_comments WHERE id = :id AND is_deleted = 0`,
      { id: commentId },
    );
    const c = rows[0];
    if (!c) throw new NotFoundException('Comment not found');
    if (c.user_id !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your comment');
    }
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE post_comments SET is_deleted = 1, deleted_at = SYSTIMESTAMP WHERE id = :id`,
        { id: commentId },
      );
      await conn.execute(
        `UPDATE posts SET comment_count = GREATEST(comment_count - 1, 0) WHERE id = :id`,
        { id: c.post_id },
      );
    });
    return { deleted: true };
  }

  // ---------- follows ----------

  async toggleFollow(me: AuthUser, targetUserId: number) {
    if (targetUserId === me.id) throw new BadRequestException('Cannot follow yourself');
    const target = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE id = :id AND deleted_at IS NULL AND status = 'ACTIVE'`,
      { id: targetUserId },
    );
    if (!target[0]) throw new NotFoundException('User not found');

    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM follows WHERE follower_id = :f AND followee_id = :t`,
      { f: me.id, t: targetUserId },
    );
    if (existing[0]) {
      await this.oracle.execute(`DELETE FROM follows WHERE id = :id`, { id: existing[0].id });
      return { following: false };
    }
    await this.oracle.execute(
      `INSERT INTO follows (id, follower_id, followee_id, created_at)
       VALUES (follows_seq.NEXTVAL, :f, :t, SYSTIMESTAMP)`,
      { f: me.id, t: targetUserId },
    );
    return { following: true };
  }

  async following(me: AuthUser, userId?: number) {
    const uid = userId ?? me.id;
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, f.created_at
       FROM follows f JOIN users u ON u.id = f.followee_id
       WHERE f.follower_id = :usr AND u.deleted_at IS NULL
       ORDER BY f.id DESC FETCH FIRST 200 ROWS ONLY`,
      { usr: uid },
    );
  }

  async followers(me: AuthUser, userId?: number) {
    const uid = userId ?? me.id;
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, f.created_at
       FROM follows f JOIN users u ON u.id = f.follower_id
       WHERE f.followee_id = :usr AND u.deleted_at IS NULL
       ORDER BY f.id DESC FETCH FIRST 200 ROWS ONLY`,
      { usr: uid },
    );
  }

  // ---------- saved posts ----------

  async toggleSave(me: AuthUser, postId: number) {
    await this.getPost(postId, me.id);
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM saved_posts WHERE user_id = :u AND post_id = :p`,
      { u: me.id, p: postId },
    );
    if (existing[0]) {
      await this.oracle.execute(`DELETE FROM saved_posts WHERE id = :id`, { id: existing[0].id });
      return { saved: false };
    }
    await this.oracle.execute(
      `INSERT INTO saved_posts (id, user_id, post_id, created_at)
       VALUES (saved_posts_seq.NEXTVAL, :u, :p, SYSTIMESTAMP)`,
      { u: me.id, p: postId },
    );
    return { saved: true };
  }

  async savedPosts(me: AuthUser, limit = 20) {
    const lim = Math.min(Math.max(limit, 1), 50);
    return this.oracle.query(
      `${POST_SELECT}
       JOIN saved_posts sp ON sp.post_id = p.id AND sp.user_id = :me
       WHERE p.is_deleted = 0
       ORDER BY sp.id DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, viewer: me.id, lim },
    );
  }

  /** Own archived posts — owner only, newest first */
  async archivedPosts(me: AuthUser, limit = 50) {
    const lim = Math.min(Math.max(limit, 1), 100);
    return this.oracle.query(
      `${POST_SELECT}
       WHERE p.author_id = :me AND p.is_deleted = 0 AND p.is_archived = 1
       ORDER BY p.id DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, viewer: me.id, lim },
    );
  }

  async sharePost(me: AuthUser, postId: number) {
    await this.getPost(postId, me.id);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO post_shares (id, post_id, user_id, created_at)
         VALUES (post_shares_seq.NEXTVAL, :p, :u, SYSTIMESTAMP)`,
        { p: postId, u: me.id },
      );
      await conn.execute(`UPDATE posts SET share_count = share_count + 1 WHERE id = :id`, { id: postId });
    });
    return { shared: true };
  }

  // ---------- stories ----------

  async createStory(me: AuthUser, dto: CreateStoryDto) {
    if (!dto.mediaId && !dto.caption?.trim()) {
      throw new BadRequestException('Story needs media or caption');
    }
    const hours = dto.expiresInHours ?? 24;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO stories (id, author_id, media_id, caption, visibility, expires_at, created_at)
         VALUES (stories_seq.NEXTVAL, :author, :media, :caption, :vis,
           SYSTIMESTAMP + NUMTODSINTERVAL(:hours, 'HOUR'), SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          author: me.id, media: dto.mediaId ?? null, caption: dto.caption ?? null,
          vis: dto.visibility ?? 'EVERYONE', hours,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return this.getStory(id);
  }

  async activeStories(me: AuthUser) {
    return this.oracle.query(
      `SELECT s.id, s.author_id, s.media_id, s.caption, s.visibility, s.expires_at, s.created_at,
              u.username AS author_username, u.display_name AS author_name, u.avatar_url AS author_avatar,
              (SELECT COUNT(*) FROM story_views sv WHERE sv.story_id = s.id) AS view_count,
              (SELECT COUNT(*) FROM story_views sv WHERE sv.story_id = s.id AND sv.viewer_id = :me) AS viewed_by_me
       FROM stories s JOIN users u ON u.id = s.author_id
       WHERE s.deleted_at IS NULL AND s.expires_at > SYSTIMESTAMP AND u.deleted_at IS NULL
         AND (s.author_id = :me OR s.visibility = 'EVERYONE'
              OR (s.visibility = 'FRIENDS' AND s.author_id IN (
                    SELECT friend_id FROM friendships WHERE user_id = :me AND status='ACCEPTED' AND deleted_at IS NULL
                    UNION SELECT user_id FROM friendships WHERE friend_id = :me AND status='ACCEPTED' AND deleted_at IS NULL)))
       ORDER BY s.id DESC FETCH FIRST 100 ROWS ONLY`,
      { me: me.id },
    );
  }

  async viewStory(me: AuthUser, storyId: number) {
    const story = await this.oracle.query<{ author_id: number }>(
      `SELECT author_id FROM stories WHERE id = :id AND expires_at > SYSTIMESTAMP AND deleted_at IS NULL`,
      { id: storyId },
    );
    if (!story[0]) throw new NotFoundException('Story not found or expired');
    await this.oracle.execute(
      `MERGE INTO story_views sv
       USING (SELECT :sid AS story_id, :vid AS viewer_id FROM dual) s
       ON (sv.story_id = s.story_id AND sv.viewer_id = s.viewer_id)
       WHEN NOT MATCHED THEN INSERT (id, story_id, viewer_id, viewed_at)
            VALUES (story_views_seq.NEXTVAL, :sid, :vid, SYSTIMESTAMP)`,
      { sid: storyId, vid: me.id },
    );
    return { viewed: true };
  }

  private async getStory(id: number) {
    const rows = await this.oracle.query(
      `SELECT s.*, u.username AS author_username, u.display_name AS author_name, u.avatar_url AS author_avatar
       FROM stories s JOIN users u ON u.id = s.author_id WHERE s.id = :id`,
      { id },
    );
    return rows[0];
  }

  // ---------- hashtags / trending ----------

  async trendingHashtags(limit = 20) {
    return this.oracle.query(
      `SELECT tag, usage_count FROM hashtags ORDER BY usage_count DESC FETCH FIRST :lim ROWS ONLY`,
      { lim: Math.min(limit, 50) },
    );
  }

  async postsByHashtag(tag: string, limit = 20) {
    return this.oracle.query(
      `${POST_SELECT}
       JOIN post_hashtags ph ON ph.post_id = p.id
       JOIN hashtags h ON h.id = ph.hashtag_id AND h.tag = :tag
       WHERE p.is_deleted = 0
       ORDER BY p.id DESC FETCH FIRST :lim ROWS ONLY`,
      { tag: tag.toLowerCase(), viewer: 0, lim: Math.min(limit, 50) },
    );
  }

  // ---------- story reactions ----------
  async reactToStory(me: AuthUser, storyId: number, reaction: string) {
    const story = await this.oracle.query<{ author_id: number }>(
      `SELECT author_id FROM stories WHERE id = :id AND expires_at > SYSTIMESTAMP AND deleted_at IS NULL`,
      { id: storyId });
    if (!story[0]) throw new NotFoundException('Story not found or expired');
    const emoji = (reaction ?? '❤️').slice(0, 20);
    const existing = await this.oracle.query<{ id: number; reaction: string }>(
      `SELECT id, reaction FROM story_reactions WHERE story_id = :sid AND user_id = :tuid`,
      { sid: storyId, tuid: me.id });
    if (existing[0]) {
      if (existing[0].reaction === emoji) {
        await this.oracle.execute(
          `DELETE FROM story_reactions WHERE id = :id`, { id: existing[0].id });
        return { reacted: false };
      }
      await this.oracle.execute(
        `UPDATE story_reactions SET reaction = :r WHERE id = :id`, { r: emoji, id: existing[0].id });
      return { reacted: true, reaction: emoji };
    }
    await this.oracle.execute(
      `INSERT INTO story_reactions (id, story_id, user_id, reaction, created_at)
       VALUES (story_reactions_seq.NEXTVAL, :sid, :tuid, :r, SYSTIMESTAMP)`,
      { sid: storyId, tuid: me.id, r: emoji });
    if (Number(story[0].author_id) !== me.id) {
      this.notifications.create(Number(story[0].author_id), 'SOCIAL', 'Story reaction',
        'Someone reacted to your story', '/moments').catch(() => undefined);
    }
    return { reacted: true, reaction: emoji };
  }

  async storyReactions(storyId: number) {
    return this.oracle.query(
      `SELECT sr.reaction, u.username, u.display_name, u.avatar_url
       FROM story_reactions sr JOIN users u ON u.id = sr.user_id
       WHERE sr.story_id = :sid ORDER BY sr.id DESC FETCH FIRST 100 ROWS ONLY`,
      { sid: storyId });
  }

  // ---------- activity feed (interactions on my posts) ----------
  async activityFeed(me: AuthUser, limit = 30) {
    return this.oracle.query(
      `SELECT * FROM (
         SELECT 'LIKE' AS kind, pl.created_at AS at, u.username AS actor, u.display_name AS actorName,
                p.id AS postId, p.text_content AS postText
         FROM post_likes pl JOIN posts p ON p.id = pl.post_id JOIN users u ON u.id = pl.user_id
         WHERE p.author_id = :me AND p.is_deleted = 0 AND pl.user_id != :me
         UNION ALL
         SELECT 'COMMENT', pc.created_at, u.username, u.display_name, p.id, p.text_content
         FROM post_comments pc JOIN posts p ON p.id = pc.post_id JOIN users u ON u.id = pc.user_id
         WHERE p.author_id = :me AND p.is_deleted = 0 AND pc.user_id != :me
         UNION ALL
         SELECT 'SHARE', ps.created_at, u.username, u.display_name, p.id, p.text_content
         FROM post_shares ps JOIN posts p ON p.id = ps.post_id JOIN users u ON u.id = ps.user_id
         WHERE p.author_id = :me AND p.is_deleted = 0 AND ps.user_id != :me
         UNION ALL
         SELECT 'MENTION', pm.created_at, u.username, u.display_name, p.id, p.text_content
         FROM post_mentions pm
         JOIN posts p ON p.id = pm.post_id
         JOIN users u ON u.id = p.author_id
         WHERE pm.mentioned_user_id = :me AND p.author_id != :me AND p.is_deleted = 0
       ) ORDER BY at DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, lim: Math.min(limit, 100) },
    );
  }

  // ---------- mentions feed ----------
  async mentionsFeed(me: AuthUser, limit = 30) {
    return this.oracle.query(
      `${POST_SELECT}
       JOIN post_mentions pm ON pm.post_id = p.id AND pm.mentioned_user_id = :me
       WHERE p.is_deleted = 0
       ORDER BY p.id DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, lim: Math.min(limit, 100) },
    );
  }

  // ---------- reactions (7 types) ----------
  private static readonly REACTIONS = new Set(['LIKE', 'LOVE', 'CARE', 'HAHA', 'WOW', 'SAD', 'ANGRY']);

  async setReaction(me: AuthUser, postId: number, reaction: string) {
    const r = String(reaction).toUpperCase();
    if (!SocialService.REACTIONS.has(r)) throw new BadRequestException('Invalid reaction');
    await this.getPost(postId, me.id);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(`DELETE FROM post_reactions WHERE post_id = :p AND user_id = :u`, { p: postId, u: me.id });
      await conn.execute(
        `INSERT INTO post_reactions (id, post_id, user_id, reaction, created_at)
         VALUES (post_reactions_seq.NEXTVAL, :p, :u, :r, SYSTIMESTAMP)`,
        { p: postId, u: me.id, r });
      await conn.execute(
        `UPDATE posts SET like_count = (SELECT COUNT(*) FROM post_reactions WHERE post_id = :p)
         WHERE id = :p`, { p: postId });
    });
    return this.reactionSummary(postId, me.id);
  }

  async removeReaction(me: AuthUser, postId: number) {
    await this.getPost(postId, me.id);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(`DELETE FROM post_reactions WHERE post_id = :p AND user_id = :u`, { p: postId, u: me.id });
      await conn.execute(
        `UPDATE posts SET like_count = (SELECT COUNT(*) FROM post_reactions WHERE post_id = :p)
         WHERE id = :p`, { p: postId });
    });
    return this.reactionSummary(postId, me.id);
  }

  async reactionSummary(postId: number, viewerId: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT reaction, COUNT(*) AS c,
         SUM(CASE WHEN user_id = :v THEN 1 ELSE 0 END) AS mine
       FROM post_reactions WHERE post_id = :p GROUP BY reaction`,
      { p: postId, v: viewerId });
    const breakdown: Record<string, number> = {};
    let mine: string | null = null;
    let total = 0;
    for (const r of rows) {
      const k = String(r.reaction);
      breakdown[k] = Number(r.c);
      total += Number(r.c);
      if (Number(r.mine) > 0) mine = k;
    }
    return { postId, total, breakdown, myReaction: mine };
  }

  // ---------- post edit / pin / archive / permanent delete ----------
  async editPost(me: AuthUser, postId: number, dto: { text?: string; visibility?: string }) {
    const post = await this.getPost(postId, me.id);
    if (Number(post.author_id) !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your post');
    }
    if (dto.visibility && !['PUBLIC', 'FRIENDS', 'PRIVATE'].includes(dto.visibility)) {
      throw new BadRequestException('Invalid visibility');
    }
    const sets: string[] = ['edited_at = SYSTIMESTAMP', 'updated_at = SYSTIMESTAMP'];
    const binds: Record<string, unknown> = { id: postId };
    if (dto.text !== undefined) { sets.push('text_content = :text'); binds.text = dto.text; }
    if (dto.visibility) { sets.push('visibility = :vis'); binds.vis = dto.visibility; }
    await this.oracle.execute(`UPDATE posts SET ${sets.join(', ')} WHERE id = :id`, binds);
    return this.getPost(postId, me.id);
  }

  async setPostFlag(me: AuthUser, postId: number, flag: 'pin' | 'archive', value: boolean) {
    const post = await this.getPost(postId, me.id);
    if (Number(post.author_id) !== me.id) throw new ForbiddenException('Not your post');
    const col = flag === 'pin' ? 'is_pinned' : 'is_archived';
    await this.oracle.execute(
      `UPDATE posts SET ${col} = :v, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { v: value ? 1 : 0, id: postId });
    return { postId, [flag === 'pin' ? 'pinned' : 'archived']: value };
  }

  /** Hard delete — author or admin only. Removes post + all dependent rows. */
  async permanentDeletePost(me: AuthUser, postId: number) {
    const post = await this.oracle.query<{ author_id: number }>(
      `SELECT author_id FROM posts WHERE id = :id AND is_deleted = 0`, { id: postId });
    if (!post[0]) throw new NotFoundException('Post not found');
    if (Number(post[0].author_id) !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your post');
    }
    await this.oracle.transaction(async (conn) => {
      for (const t of ['post_reactions', 'post_likes', 'post_comments', 'post_media',
                       'post_shares', 'post_hashtags', 'post_mentions', 'saved_posts']) {
        await conn.execute(`DELETE FROM ${t} WHERE post_id = :p`, { p: postId });
      }
      await conn.execute(`DELETE FROM posts WHERE id = :p`, { p: postId });
    });
    return { deleted: true };
  }

  // ---- Live streaming (self-hosted LiveKit) ----
  private static readonly LK_API_KEY = process.env.LIVEKIT_API_KEY || 'devkey';
  private static readonly LK_API_SECRET = process.env.LIVEKIT_API_SECRET || 'devsecret0123456789abcdef';
  private static readonly LK_URL = process.env.LIVEKIT_URL || 'ws://localhost:7880';

  private lkToken(identity: string, name: string, room: string, canPublish: boolean) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const jwt = require('jsonwebtoken');
    const now = Math.floor(Date.now() / 1000);
    return jwt.sign({
      iss: SocialService.LK_API_KEY, sub: identity, name,
      nbf: now - 10, exp: now + 6 * 3600,
      video: { room, roomJoin: true, canPublish, canSubscribe: true },
    }, SocialService.LK_API_SECRET, { algorithm: 'HS256' });
  }

  async startLive(me: AuthUser, title: string) {
    if (!title?.trim()) throw new BadRequestException('Title required');
    const room = `live-${me.id}-${Date.now().toString(36)}`;
    await this.oracle.execute(
      `INSERT INTO live_streams (host_id, title, room_name, status) VALUES (:h, :t, :r, 'LIVE')`,
      { h: me.id, t: title.trim().slice(0, 200), r: room });
    const idRows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM live_streams WHERE room_name = :r`, { r: room });
    const id = idRows[0]?.id;
    return {
      id, room, url: SocialService.LK_URL,
      token: this.lkToken(String(me.id), me.username || `user-${me.id}`, room, true),
    };
  }

  async activeLive() {
    return this.oracle.query(
      `SELECT l.id, l.title, l.room_name, l.started_at, l.viewer_count,
              u.display_name AS host_name, u.username AS host_username, u.avatar_url AS host_avatar
         FROM live_streams l JOIN users u ON u.id = l.host_id
        WHERE l.status = 'LIVE' ORDER BY l.started_at DESC FETCH FIRST 20 ROWS ONLY`);
  }

  async endLive(me: AuthUser, id: number) {
    const rows = await this.oracle.query<{ host_id: number }>(
      `SELECT host_id FROM live_streams WHERE id = :id AND status = 'LIVE'`, { id });
    if (!rows[0]) throw new NotFoundException('Live stream not found');
    if (Number(rows[0].host_id) !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your stream');
    }
    await this.oracle.execute(
      `UPDATE live_streams SET status = 'ENDED', ended_at = SYSTIMESTAMP WHERE id = :id`, { id });
    return { ended: true };
  }

  async liveToken(me: AuthUser, room: string, canPublish = false) {
    const rows = await this.oracle.query<{ status: string }>(
      `SELECT status FROM live_streams WHERE room_name = :r`, { r: room });
    if (!rows[0] || rows[0].status !== 'LIVE') throw new NotFoundException('Stream not live');
    return {
      url: SocialService.LK_URL, room,
      token: this.lkToken(String(me.id), me.username || `user-${me.id}`, room, canPublish),
    };
  }
}
