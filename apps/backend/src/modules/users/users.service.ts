import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { OracleService } from '../../database/oracle.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import {
  ChangePasswordDto,
  ExtendedProfileDto,
  PrivacySettingsDto,
  UpdateProfileDto,
} from './dto/user.dto';

const PUBLIC_USER_COLS = `u.id, u.username, u.display_name, u.first_name, u.last_name,
  u.bio, u.avatar_url, u.cover_url, u.cover_position, u.avatar_position, u.phone, u.email, u.status, u.locale,
  u.professional_mode, u.professional_category, u.profile_locked,
  u.temp_avatar_media_id, u.temp_avatar_expires_at,
  u.last_seen_at, u.created_at`;

const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'root', 'system', 'support', 'help', 'official',
  'nexbd', 'null', 'undefined', 'api', 'www', 'mail', 'webmaster',
]);

@Injectable()
export class UsersService {
  constructor(
    private readonly oracle: OracleService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async getMe(user: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT ${PUBLIC_USER_COLS},
              NVL((SELECT LISTAGG(r.code, ',') WITHIN GROUP (ORDER BY r.code)
                   FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = u.id AND ur.deleted_at IS NULL), '') AS roles
       FROM users u WHERE u.id = :id`,
      { id: user.id },
    );
    const me = rows[0] as Record<string, unknown> | undefined;
    if (!me) throw new NotFoundException('User not found');
    return { ...this.applyTempAvatar(me), roles: String(me.roles ?? '').split(',').filter(Boolean) };
  }

  /** If a temporary avatar is active, surface it as avatar_url + expiry metadata. */
  private applyTempAvatar<T extends Record<string, unknown>>(me: T): T & Record<string, unknown> {
    const rec = me as Record<string, unknown>;
    const mediaId = rec.temp_avatar_media_id;
    const expires = rec.temp_avatar_expires_at as string | Date | null;
    const active = mediaId != null && expires != null && new Date(expires).getTime() > Date.now();
    rec.avatar_url = active ? `/api/media/${mediaId}/content` : rec.avatar_url;
    rec.temp_avatar_active = active;
    return me as T & Record<string, unknown>;
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    if (dto.username) {
      const uname = dto.username.toLowerCase();
      if (RESERVED_USERNAMES.has(uname)) {
        throw new BadRequestException('This username is reserved');
      }
      const taken = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM users WHERE LOWER(username) = :u AND id != :id AND deleted_at IS NULL`,
        { u: uname, id: user.id },
      );
      if (taken[0].c > 0) throw new ConflictException('Username already taken');
    }
    const fields: string[] = [];
    const binds: Record<string, unknown> = { id: user.id };
    const map: Record<string, string> = {
      displayName: 'display_name', firstName: 'first_name', lastName: 'last_name',
      username: 'username', bio: 'bio', avatarUrl: 'avatar_url', coverUrl: 'cover_url',
      coverPosition: 'cover_position', avatarPosition: 'avatar_position', locale: 'locale',
    };
    for (const [key, col] of Object.entries(map)) {
      const val = (dto as Record<string, unknown>)[key];
      if (val !== undefined) {
        fields.push(`${col} = :${key}`);
        binds[key] = val;
      }
    }
    if (fields.length === 0) return this.getMe(user);
    fields.push('updated_at = SYSDATE');
    await this.oracle.execute(
      `UPDATE users SET ${fields.join(', ')} WHERE id = :id AND deleted_at IS NULL`,
      binds,
    );
    return this.getMe(user);
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto) {
    const rows = await this.oracle.query<{ password_hash: string | null }>(
      `SELECT password_hash FROM users WHERE id = :id`,
      { id: user.id },
    );
    const current = rows[0]?.password_hash;
    if (current && !(await bcrypt.compare(dto.currentPassword, current))) {
      throw new BadRequestException('Current password is incorrect');
    }
    const hash = await bcrypt.hash(dto.newPassword, 10);
    await this.oracle.execute(
      `UPDATE users SET password_hash = :hash, updated_at = SYSDATE WHERE id = :id`,
      { hash, id: user.id },
    );
    // Revoke all refresh tokens on password change
    await this.oracle.execute(
      `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE user_id = :id AND revoked_at IS NULL`,
      { id: user.id },
    );
    return { changed: true };
  }

  async getPrivacy(user: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT profile_visibility, last_seen_visibility, online_status_visibility,
              story_visibility, message_requests_from
       FROM user_privacy WHERE user_id = :id`,
      { id: user.id },
    );
    if (rows.length === 0) {
      await this.oracle.execute(
        `INSERT INTO user_privacy (id, user_id, created_at, updated_at)
         VALUES (user_privacy_seq.NEXTVAL, :id, SYSDATE, SYSDATE)`,
        { id: user.id },
      );
      return this.getPrivacy(user);
    }
    return rows[0];
  }

  async updatePrivacy(user: AuthUser, dto: PrivacySettingsDto) {
    const fields: string[] = [];
    const binds: Record<string, unknown> = { id: user.id };
    const map: Record<string, string> = {
      profileVisibility: 'profile_visibility', lastSeenVisibility: 'last_seen_visibility',
      onlineStatusVisibility: 'online_status_visibility', storyVisibility: 'story_visibility',
      messageRequestsFrom: 'message_requests_from',
    };
    for (const [key, col] of Object.entries(map)) {
      const val = (dto as Record<string, unknown>)[key];
      if (val !== undefined) {
        fields.push(`${col} = :${key}`);
        binds[key] = val;
      }
    }
    if (fields.length === 0) return this.getPrivacy(user);
    fields.push('updated_at = SYSDATE');
    await this.getPrivacy(user); // ensure row exists
    await this.oracle.execute(
      `UPDATE user_privacy SET ${fields.join(', ')} WHERE user_id = :id`,
      binds,
    );
    return this.getPrivacy(user);
  }

  async listDevices(user: AuthUser) {
    return this.oracle.query(
      `SELECT id, device_id, device_name, platform, last_seen_at, created_at
       FROM user_devices WHERE user_id = :id ORDER BY last_seen_at DESC NULLS LAST`,
      { id: user.id },
    );
  }

  async removeDevice(user: AuthUser, deviceRowId: number) {
    const n = await this.oracle.execute(
      `DELETE FROM user_devices WHERE id = :id AND user_id = :userId`,
      { id: deviceRowId, userId: user.id },
    );
    if (n === 0) throw new NotFoundException('Device not found');
    return { removed: true };
  }

  async loginHistory(user: AuthUser, limit = 20) {
    return this.oracle.query(
      `SELECT id, device_name, platform, ip_address, login_method, success, created_at
       FROM login_history WHERE user_id = :id ORDER BY id DESC FETCH FIRST :lim ROWS ONLY`,
      { id: user.id, lim: Math.min(limit, 100) },
    );
  }

  async requestAccountDeletion(user: AuthUser, reason?: string) {
    await this.oracle.execute(
      `INSERT INTO account_deletion_requests (id, user_id, reason, status, created_at)
       VALUES (account_deletion_requests_seq.NEXTVAL, :id, :reason, 'PENDING', SYSDATE)`,
      { id: user.id, reason: reason ?? null },
    );
    return { requested: true, note: 'Deletion request submitted for admin review' };
  }

  async searchUsers(query: string, limit = 20) {
    const q = `%${query}%`;
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio
       FROM users u
       WHERE u.deleted_at IS NULL AND u.status = 'ACTIVE'
         AND (LOWER(u.username) LIKE LOWER(:q) OR LOWER(u.display_name) LIKE LOWER(:q))
       FETCH FIRST :lim ROWS ONLY`,
      { q, lim: Math.min(limit, 50) },
    );
  }

  // ---------- Location / presence ----------
  async updateLocation(user: AuthUser, lat: number, lng: number) {
    if (typeof lat !== 'number' || typeof lng !== 'number' ||
        lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new BadRequestException('Invalid coordinates');
    }
    await this.oracle.execute(
      `UPDATE users SET last_lat = :lat, last_lng = :lng, last_location_at = SYSTIMESTAMP, updated_at = SYSDATE WHERE id = :id`,
      { lat, lng, id: user.id });
    return { updated: true };
  }

  /** Friends with a recent location, sorted by distance from the given point. */
  async nearbyFriends(user: AuthUser, lat: number, lng: number, radiusKm = 25, limit = 50) {
    const rows = await this.oracle.query<{
      id: number; username: string; display_name: string; avatar_url: string;
      last_lat: number; last_lng: number; last_location_at: Date;
    }>(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.last_lat, u.last_lng, u.last_location_at
       FROM friendships f JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = :me AND f.status = 'ACCEPTED' AND f.deleted_at IS NULL
         AND u.deleted_at IS NULL AND u.last_lat IS NOT NULL
       UNION
       SELECT u.id, u.username, u.display_name, u.avatar_url, u.last_lat, u.last_lng, u.last_location_at
       FROM friendships f JOIN users u ON u.id = f.user_id
       WHERE f.friend_id = :me AND f.status = 'ACCEPTED' AND f.deleted_at IS NULL
         AND u.deleted_at IS NULL AND u.last_lat IS NOT NULL`,
      { me: user.id },
    );
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dist = (aLat: number, aLng: number, bLat: number, bLng: number) => {
      const R = 6371;
      const dLat = toRad(bLat - aLat);
      const dLng = toRad(bLng - aLng);
      const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    };
    return rows
      .map((r) => ({
        ...r,
        distanceKm: Math.round(dist(lat, lng, Number(r.last_lat), Number(r.last_lng)) * 10) / 10,
      }))
      .filter((r) => r.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, Math.min(limit, 100));
  }

  async onlineStatus(ids: number[]) {
    const list = ids.slice(0, 100);
    return list.map((id) => ({ userId: id, online: this.realtime.isOnline(id) }));
  }

  // ---------- Verification badge ----------
  async requestVerification(user: AuthUser, type: string, note?: string) {
    const existing = await this.oracle.query<{ status: string }>(
      `SELECT status FROM user_verifications WHERE user_id = :u AND status = 'PENDING'`, { u: user.id });
    if (existing[0]) throw new ConflictException('A verification request is already pending');
    await this.oracle.execute(
      `INSERT INTO user_verifications (id, user_id, type, status, note, created_at)
       VALUES (user_verifications_seq.NEXTVAL, :u, :t, 'PENDING', :n, SYSTIMESTAMP)`,
      { u: user.id, t: (type ?? 'PROFILE').toUpperCase(), n: note ?? null });
    return { requested: true, status: 'PENDING' };
  }

  async verificationStatus(user: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT id, type, status, note, created_at AS createdAt, reviewed_at AS reviewedAt
       FROM user_verifications WHERE user_id = :u ORDER BY id DESC FETCH FIRST 5 ROWS ONLY`,
      { u: user.id });
    const me = await this.oracle.query<{ is_verified: number }>(
      `SELECT is_verified FROM users WHERE id = :u`, { u: user.id });
    return { verified: Number(me[0]?.is_verified) === 1, requests: rows };
  }

  /** Admin: approve/reject a verification request. */
  async reviewVerification(adminId: number, requestId: number, approve: boolean) {
    const rows = await this.oracle.query<{ user_id: number; status: string }>(
      `SELECT user_id, status FROM user_verifications WHERE id = :id`, { id: requestId });
    const r = rows[0];
    if (!r) throw new NotFoundException('Verification request not found');
    if (r.status !== 'PENDING') throw new BadRequestException('Request already reviewed');
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE user_verifications SET status = :st, reviewed_by = :revBy, reviewed_at = SYSTIMESTAMP WHERE id = :id`,
        { st: approve ? 'APPROVED' : 'REJECTED', revBy: adminId, id: requestId });
      if (approve) {
        await conn.execute(
          `UPDATE users SET is_verified = 1, updated_at = SYSDATE WHERE id = :u`, { u: r.user_id });
      }
    });
    return { status: approve ? 'APPROVED' : 'REJECTED' };
  }

  async pendingVerifications() {
    return this.oracle.query(
      `SELECT v.id, v.type, v.note, v.created_at AS createdAt, u.id AS userId, u.username, u.display_name
       FROM user_verifications v JOIN users u ON u.id = v.user_id
       WHERE v.status = 'PENDING' ORDER BY v.id`,
    );
  }

  // ---------- Extended profile (user_profiles) ----------

  async getExtendedProfile(user: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT * FROM user_profiles WHERE user_id = :id`, { id: user.id });
    const profile = rows[0] ?? null;
    const completion = await this.profileCompletion(user.id);
    return { profile, completionPercent: completion };
  }

  async updateExtendedProfile(user: AuthUser, dto: ExtendedProfileDto) {
    const colMap: Record<string, string> = {
      dateOfBirth: 'date_of_birth', gender: 'gender', country: 'country', city: 'city',
      profession: 'profession', education: 'education', website: 'website',
      socialLinks: 'social_links', interests: 'interests',
      relationshipStatus: 'relationship_status', customStatus: 'custom_status',
      profileTheme: 'profile_theme', phoneVisibility: 'phone_visibility',
      birthdayVisibility: 'birthday_visibility', friendsVisibility: 'friends_visibility',
    };
    const fields: string[] = [];
    const binds: Record<string, unknown> = { u: user.id };
    for (const [key, col] of Object.entries(colMap)) {
      const val = (dto as Record<string, unknown>)[key];
      if (val !== undefined) {
        fields.push(`${col} = :${key}`);
        binds[key] = key === 'dateOfBirth' && val
          ? new Date(`${val}T00:00:00Z`) : val;
      }
    }
    // Validate JSON-ish fields lightly.
    for (const key of ['socialLinks', 'interests']) {
      const val = binds[key];
      if (typeof val === 'string' && val) {
        try { JSON.parse(val); } catch { throw new BadRequestException(`${key} must be valid JSON`); }
      }
    }
    if (fields.length === 0) return this.getExtendedProfile(user);
    const sets = fields.map((f) => f.split('=')[0].trim());
    const vals = fields.map((f) => f.split('=')[1].trim());
    await this.oracle.execute(
      `MERGE INTO user_profiles p
       USING (SELECT :u AS user_id FROM dual) s
       ON (p.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET ${sets.map((c, i) => `${c} = ${vals[i]}`).join(', ')},
         updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (user_id, ${sets.join(', ')}, updated_at)
         VALUES (:u, ${vals.join(', ')}, SYSTIMESTAMP)`,
      binds);
    return this.getExtendedProfile(user);
  }

  /** Profile completion percentage across core fields. */
  private async profileCompletion(userId: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT u.display_name, u.username, u.bio, u.avatar_url, u.cover_url,
              p.date_of_birth, p.gender, p.country, p.city, p.profession,
              p.education, p.website, p.interests
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = :id`, { id: userId });
    const r = rows[0];
    if (!r) return 0;
    const fields = ['display_name', 'username', 'bio', 'avatar_url', 'cover_url',
      'date_of_birth', 'gender', 'country', 'city', 'profession',
      'education', 'website', 'interests'];
    const filled = fields.filter((f) => r[f] != null && String(r[f]).length > 0).length;
    return Math.round((filled / fields.length) * 100);
  }

  // ---------- Public profile (privacy enforced server-side) ----------
  async getPublicProfile(viewer: AuthUser, userId: number) {
    const target = await this.oracle.query<Record<string, unknown>>(
      `SELECT u.id, u.username, u.display_name, u.first_name, u.last_name, u.bio,
              u.avatar_url, u.cover_url, u.phone, u.email, u.is_verified, u.is_online,
              u.last_seen_at, u.created_at, u.locale,
              p.date_of_birth, p.gender, p.country, p.city, p.profession,
              p.education, p.website, p.social_links, p.interests,
              p.relationship_status, p.custom_status, p.profile_theme,
              p.phone_visibility, p.birthday_visibility, p.friends_visibility,
              pv.profile_visibility, pv.last_seen_visibility, pv.online_status_visibility,
              pv.message_requests_from,
              u.professional_mode, u.professional_category, u.profile_locked,
              u.temp_avatar_media_id, u.temp_avatar_expires_at
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_privacy pv ON pv.user_id = u.id
       WHERE u.id = :id AND u.deleted_at IS NULL`, { id: userId });
    const t = target[0];
    if (!t) throw new NotFoundException('User not found');

    const isSelf = viewer.id === userId;
    const vis = (v: unknown, fb = 'EVERYONE') => String(v ?? fb).toUpperCase();
    const allowed = async (level: string) => {
      if (isSelf || level === 'EVERYONE') return true;
      if (level === 'FRIENDS') return this.areFriends(viewer.id, userId);
      return false; // PRIVATE / NOBODY
    };

    // Block check both directions.
    const blocked = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blocked_users
       WHERE (user_id = :a AND blocked_user_id = :b)
          OR (user_id = :b AND blocked_user_id = :a)`,
      { a: viewer.id, b: userId });
    const isBlocked = Number(blocked[0]?.c ?? 0) > 0;

    const profileVisible = await allowed(vis(t.profile_visibility)) || isSelf;
    if (!profileVisible && !isSelf) {
      throw new NotFoundException('User not found');
    }

    // Profile lock: non-friends see only a minimal locked card.
    const locked = Number(t.profile_locked ?? 0) === 1;
    if (locked && !isSelf && !(await this.areFriends(viewer.id, userId))) {
      return {
        id: t.id, username: t.username, display_name: t.display_name,
        avatar_url: t.avatar_url, locked: true, isBlocked,
      };
    }

    // Viewer relationship for action buttons.
    const relationship = isSelf ? 'self' : await this.relationship(viewer.id, userId);

    const out: Record<string, unknown> = this.applyTempAvatar({
      id: t.id, username: t.username, display_name: t.display_name,
      first_name: t.first_name, last_name: t.last_name, bio: t.bio,
      avatar_url: t.avatar_url, cover_url: t.cover_url, is_verified: t.is_verified,
      created_at: t.created_at, locale: t.locale,
      professional_mode: Number(t.professional_mode ?? 0) === 1,
      professional_category: t.professional_category,
      relationship,
      temp_avatar_media_id: t.temp_avatar_media_id,
      temp_avatar_expires_at: t.temp_avatar_expires_at,
      custom_status: isSelf || await allowed(vis(t.friends_visibility, 'FRIENDS')) || vis(t.profile_visibility) === 'EVERYONE'
        ? t.custom_status : null,
      profile_theme: isSelf ? t.profile_theme : null,
      isBlocked,
    });

    // Presence honors privacy.
    const onlineVis = vis(t.online_status_visibility);
    const lastSeenVis = vis(t.last_seen_visibility);
    if (isSelf || await allowed(onlineVis)) {
      out.is_online = this.realtime.isOnline(userId);
    }
    if (isSelf || await allowed(lastSeenVis)) {
      out.last_seen_at = t.last_seen_at;
    }

    // Sensitive fields per-field visibility.
    const dobVis = vis(t.birthday_visibility, 'FRIENDS');
    const phoneVis = vis(t.phone_visibility, 'FRIENDS');
    const friendsVis = vis(t.friends_visibility, 'FRIENDS');
    if (await allowed(dobVis)) {
      out.date_of_birth = t.date_of_birth; out.gender = t.gender;
    }
    if (await allowed(phoneVis)) { out.phone = t.phone; }
    if (await allowed(friendsVis) || isSelf) {
      out.country = t.country; out.city = t.city; out.profession = t.profession;
      out.education = t.education; out.website = t.website;
      out.social_links = t.social_links; out.interests = t.interests;
      out.relationship_status = t.relationship_status;
    } else if (isSelf) {
      out.country = t.country; out.city = t.city; out.profession = t.profession;
      out.education = t.education; out.website = t.website;
      out.social_links = t.social_links; out.interests = t.interests;
      out.relationship_status = t.relationship_status;
    }

    // Social counts (friends/followers/following) when allowed.
    if (isSelf || await allowed(friendsVis)) {
      const counts = await this.socialCounts(userId);
      out.friends_count = counts.friends;
      out.followers_count = counts.followers;
      out.following_count = counts.following;
    }

    // Story ring: active stories + whether the viewer has unseen ones.
    const storyRows = await this.oracle.query<{ c: number; unseen: number }>(
      `SELECT
         (SELECT COUNT(*) FROM stories s
           WHERE s.author_id = :t AND s.expires_at > SYSTIMESTAMP AND s.deleted_at IS NULL) AS c,
         (SELECT COUNT(*) FROM stories s2
           WHERE s2.author_id = :t AND s2.expires_at > SYSTIMESTAMP AND s2.deleted_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM story_views sv
               WHERE sv.story_id = s2.id AND sv.viewer_id = :v)) AS unseen
       FROM dual`,
      { t: userId, v: viewer.id });
    const sr = storyRows[0] ?? {};
    out.has_story = Number(sr.c ?? 0) > 0;
    out.story_unseen = Number(sr.unseen ?? 0) > 0;
    return out;
  }

  private async areFriends(a: number, b: number) {
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM friendships
       WHERE status = 'ACCEPTED' AND deleted_at IS NULL
         AND ((user_id = :a AND friend_id = :b) OR (user_id = :b AND friend_id = :a))`,
      { a, b });
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private async socialCounts(userId: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM friendships WHERE status='ACCEPTED' AND deleted_at IS NULL
          AND (user_id = :u OR friend_id = :u)) AS friends,
        (SELECT COUNT(*) FROM follows WHERE followee_id = :u) AS followers,
        (SELECT COUNT(*) FROM follows WHERE follower_id = :u) AS following
       FROM dual`, { u: userId });
    const r = rows[0] ?? {};
    return { friends: Number(r.friends ?? 0), followers: Number(r.followers ?? 0),
      following: Number(r.following ?? 0) };
  }

  // ---------- Profile photo management ----------
  async setAvatar(user: AuthUser, mediaId: number) {
    const media = await this.oracle.query<{ owner_id: number; mime_type: string; deleted_at: unknown }>(
      `SELECT owner_id, mime_type, deleted_at FROM media_files WHERE id = :id`, { id: mediaId });
    const m = media[0];
    if (!m || m.deleted_at) throw new NotFoundException('Media not found');
    if (Number(m.owner_id) !== user.id) throw new ForbiddenException('Not your media');
    if (!String(m.mime_type).startsWith('image/')) {
      throw new BadRequestException('Avatar must be an image');
    }
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE users SET avatar_url = :url, updated_at = SYSDATE WHERE id = :id`,
        { url: `/api/media/${mediaId}/content`, id: user.id });
      await conn.execute(
        `INSERT INTO profile_photo_history (id, user_id, media_id, set_at)
         VALUES (profile_photo_history_seq.NEXTVAL, :u, :mid, SYSTIMESTAMP)`,
        { u: user.id, mid: mediaId });
    });
    return this.getMe(user);
  }

  async removeAvatar(user: AuthUser) {
    await this.oracle.execute(
      `UPDATE users SET avatar_url = NULL, updated_at = SYSDATE WHERE id = :id`,
      { id: user.id });
    return this.getMe(user);
  }

  async photoHistory(user: AuthUser) {
    return this.oracle.query(
      `SELECT h.id, h.media_id AS mediaId, h.set_at AS setAt
       FROM profile_photo_history h WHERE h.user_id = :me ORDER BY h.id DESC
       FETCH FIRST 20 ROWS ONLY`, { me: user.id });
  }

  // ---------- Featured items ----------
  async addFeatured(user: AuthUser, itemType: string, itemId: number) {
    if (!['POST', 'PHOTO', 'LINK'].includes(itemType)) {
      throw new BadRequestException('itemType must be POST, PHOTO or LINK');
    }
    await this.oracle.execute(
      `MERGE INTO user_featured f
       USING (SELECT :me AS user_id, :t AS item_type, :iid AS item_id FROM dual) s
       ON (f.user_id = s.user_id AND f.item_type = s.item_type AND f.item_id = s.item_id)
       WHEN NOT MATCHED THEN INSERT (id, user_id, item_type, item_id, sort_order, created_at)
         VALUES (user_featured_seq.NEXTVAL, :me, :t, :iid,
           (SELECT NVL(MAX(sort_order),0)+1 FROM user_featured WHERE user_id = :me), SYSTIMESTAMP)`,
      { me: user.id, t: itemType, iid: itemId });
    return this.featured(user);
  }

  async removeFeatured(user: AuthUser, itemType: string, itemId: number) {
    await this.oracle.execute(
      `DELETE FROM user_featured WHERE user_id = :me AND item_type = :t AND item_id = :iid`,
      { me: user.id, t: itemType, iid: itemId });
    return this.featured(user);
  }

  async featured(user: AuthUser) {
    return this.oracle.query(
      `SELECT id, item_type AS itemType, item_id AS itemId, sort_order AS sortOrder,
              created_at AS createdAt
       FROM user_featured WHERE user_id = :me ORDER BY sort_order`, { me: user.id });
  }

  // ---------- Profile QR ----------
  async profileQr(user: AuthUser) {
    const rows = await this.oracle.query<{ username: string; display_name: string }>(
      `SELECT username, display_name FROM users WHERE id = :u`, { u: user.id });
    const u = rows[0];
    return {
      payload: JSON.stringify({ app: 'nexbd', type: 'user', id: user.id, username: u?.username }),
      username: u?.username,
      displayName: u?.display_name,
    };
  }

  // ---------- Username / vanity URL ----------
  async checkUsername(username: string, excludeId?: number) {
    const uname = (username ?? '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(uname)) {
      return { available: false, reason: 'Username must be 3-30 chars: letters, numbers, underscore' };
    }
    if (RESERVED_USERNAMES.has(uname)) {
      return { available: false, reason: 'This username is reserved' };
    }
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM users WHERE LOWER(username) = :u AND deleted_at IS NULL
         AND (:ex IS NULL OR id != :ex)`,
      { u: uname, ex: excludeId ?? null });
    return { available: Number(rows[0]?.c ?? 0) === 0, username: uname };
  }

  async getUserByUsername(viewer: AuthUser, username: string) {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(username) = :u AND deleted_at IS NULL`,
      { u: (username ?? '').toLowerCase() });
    if (!rows[0]) throw new NotFoundException('User not found');
    return this.getPublicProfile(viewer, Number(rows[0].id));
  }

  /** Friend/follow relationship between viewer and target. */
  private async relationship(viewerId: number, targetId: number): Promise<string> {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM friendships WHERE status='ACCEPTED' AND deleted_at IS NULL
          AND ((user_id=:v AND friend_id=:t) OR (user_id=:t AND friend_id=:v))) AS friends,
        (SELECT COUNT(*) FROM friend_requests WHERE status='PENDING' AND deleted_at IS NULL
          AND sender_id=:v AND receiver_id=:t) AS sent,
        (SELECT COUNT(*) FROM friend_requests WHERE status='PENDING' AND deleted_at IS NULL
          AND sender_id=:t AND receiver_id=:v) AS received,
        (SELECT COUNT(*) FROM follows WHERE follower_id=:v AND followee_id=:t) AS following
       FROM dual`, { v: viewerId, t: targetId });
    const r = rows[0] ?? {};
    if (Number(r.friends ?? 0) > 0) return 'friend';
    if (Number(r.sent ?? 0) > 0) return 'request_sent';
    if (Number(r.received ?? 0) > 0) return 'request_received';
    if (Number(r.following ?? 0) > 0) return 'following';
    return 'none';
  }

  // ---------- Temporary avatar ----------
  async setTempAvatar(user: AuthUser, mediaId: number, ttlHours = 24) {
    const media = await this.oracle.query<{ owner_id: number; mime_type: string; deleted_at: unknown }>(
      `SELECT owner_id, mime_type, deleted_at FROM media_files WHERE id = :id`, { id: mediaId });
    const m = media[0];
    if (!m || m.deleted_at) throw new NotFoundException('Media not found');
    if (Number(m.owner_id) !== user.id) throw new ForbiddenException('Not your media');
    if (!String(m.mime_type).startsWith('image/')) {
      throw new BadRequestException('Photo must be an image');
    }
    const hours = Math.min(8760, Math.max(1, Math.floor(ttlHours)));
    await this.oracle.execute(
      `UPDATE users SET temp_avatar_media_id = :mid,
         temp_avatar_expires_at = SYSTIMESTAMP + NUMTODSINTERVAL(:h, 'HOUR'),
         updated_at = SYSDATE WHERE id = :id`,
      { mid: mediaId, h: hours, id: user.id });
    await this.oracle.execute(
      `INSERT INTO profile_photo_history (id, user_id, media_id, set_at)
       VALUES (profile_photo_history_seq.NEXTVAL, :u, :mid, SYSTIMESTAMP)`,
      { u: user.id, mid: mediaId });
    return this.getMe(user);
  }

  async clearTempAvatar(user: AuthUser) {
    await this.oracle.execute(
      `UPDATE users SET temp_avatar_media_id = NULL, temp_avatar_expires_at = NULL,
         updated_at = SYSDATE WHERE id = :id`, { id: user.id });
    return this.getMe(user);
  }

  // ---------- Professional mode & profile lock ----------
  async setProfessional(user: AuthUser, enabled: boolean, category?: string) {
    await this.oracle.execute(
      `UPDATE users SET professional_mode = :m,
         professional_category = :c, updated_at = SYSDATE WHERE id = :id`,
      { m: enabled ? 1 : 0, c: enabled ? (category ?? null) : null, id: user.id });
    return this.getMe(user);
  }

  async setProfileLock(user: AuthUser, locked: boolean) {
    await this.oracle.execute(
      `UPDATE users SET profile_locked = :l, updated_at = SYSDATE WHERE id = :id`,
      { l: locked ? 1 : 0, id: user.id });
    return this.getMe(user);
  }

  /** Real engagement stats — only counts that exist in the schema. */
  async professionalStats(user: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM posts WHERE author_id = :u AND is_deleted = 0 AND deleted_at IS NULL) AS posts,
        (SELECT COUNT(*) FROM follows WHERE followee_id = :u) AS followers,
        (SELECT COUNT(*) FROM follows WHERE follower_id = :u) AS following,
        (SELECT COUNT(*) FROM friendships WHERE status='ACCEPTED' AND deleted_at IS NULL
          AND (user_id = :u OR friend_id = :u)) AS friends,
        (SELECT COUNT(*) FROM post_likes pl JOIN posts p ON p.id = pl.post_id
          WHERE p.author_id = :u AND p.is_deleted = 0 AND p.deleted_at IS NULL) AS likes_received,
        (SELECT COUNT(*) FROM post_comments pc JOIN posts p ON p.id = pc.post_id
          WHERE p.author_id = :u AND p.is_deleted = 0 AND p.deleted_at IS NULL AND pc.is_deleted = 0) AS comments_received
       FROM dual`, { u: user.id });
    const r = rows[0] ?? {};
    const num = (v: unknown) => Number(v ?? 0);
    return {
      posts: num(r.posts), followers: num(r.followers), following: num(r.following),
      friends: num(r.friends), likesReceived: num(r.likes_received),
      commentsReceived: num(r.comments_received),
    };
  }
}
