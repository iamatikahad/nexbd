import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as oracledb from 'oracledb';
import { createHash, randomBytes } from 'crypto';
import { OracleService } from '../../database/oracle.service';
import { OtpService } from './otp.service';
import { generateSecret, otpauthUrl, verifyTotp } from './totp';
import {
  DeviceInfoDto,
  LoginDto,
  RegisterEmailDto,
  RegisterPhoneDto,
  VerifyOtpDto,
} from './dto/auth.dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly oracle: OracleService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly otp: OtpService,
  ) {}

  normalizePhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('880')) return `+${digits}`;
    if (digits.startsWith('0')) return `+88${digits}`;
    return `+${digits}`;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async registerPhone(dto: RegisterPhoneDto) {
    const phone = this.normalizePhone(dto.phone);
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE phone = :phone AND deleted_at IS NULL`,
      { phone },
    );
    if (existing.length > 0) throw new ConflictException('Phone number already registered');

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : null;
    const username = await this.generateUsername(dto.displayName, phone);

    const userId = await this.oracle.transaction(async (conn) => {
      const result = await conn.execute(
        `INSERT INTO users (id, phone, username, display_name, password_hash, status, locale, timezone, created_at, updated_at)
         VALUES (users_seq.NEXTVAL, :phone, :username, :displayName, :passwordHash, 'PENDING_VERIFICATION', 'bn', 'Asia/Dhaka', SYSDATE, SYSDATE)
         RETURNING id INTO :newId`,
        {
          phone,
          username,
          displayName: dto.displayName ?? null,
          passwordHash,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const newId = result.outBinds.newId;
      return (Array.isArray(newId) ? newId[0] : newId) as number;
    });

    await this.otp.generateAndSend(phone, 'REGISTER');
    return { userId, phone, username };
  }

  async registerEmail(dto: RegisterEmailDto) {
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE email = :email AND deleted_at IS NULL`,
      { email: dto.email.toLowerCase() },
    );
    if (existing.length > 0) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const username = await this.generateUsername(dto.displayName, dto.email);

    await this.oracle.execute(
      `INSERT INTO users (id, email, username, display_name, password_hash, status, locale, timezone, created_at, updated_at)
       VALUES (users_seq.NEXTVAL, :email, :username, :displayName, :passwordHash, 'ACTIVE', 'bn', 'Asia/Dhaka', SYSDATE, SYSDATE)`,
      {
        email: dto.email.toLowerCase(),
        username,
        displayName: dto.displayName ?? null,
        passwordHash,
      },
    );

    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE email = :email`,
      { email: dto.email.toLowerCase() },
    );
    const userId = rows[0].id;
    await this.assignRole(userId, 'USER');
    return { userId, email: dto.email.toLowerCase(), username };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const phone = this.normalizePhone(dto.phone);
    const valid = await this.otp.verify(phone, dto.otp, 'REGISTER');
    if (!valid) throw new BadRequestException('Invalid or expired OTP');

    const users = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM users WHERE phone = :phone AND deleted_at IS NULL`,
      { phone },
    );
    const user = users[0];
    if (!user) throw new BadRequestException('No pending registration for this phone');

    await this.oracle.execute(
      `UPDATE users SET status = 'ACTIVE', phone_verified_at = SYSDATE, updated_at = SYSDATE WHERE id = :id`,
      { id: user.id },
    );
    await this.assignRole(user.id, 'USER');

    return this.issueTokens(user.id);
  }

  async login(dto: LoginDto, device?: DeviceInfoDto) {
    const identifier = dto.identifier.trim();
    const rows = await this.oracle.query<{
      id: number;
      password_hash: string | null;
      status: string;
      phone: string;
      email: string;
    }>(
      `SELECT id, password_hash, status, phone, email FROM users
       WHERE (phone = :phone OR email = :email OR username = :username)
         AND deleted_at IS NULL AND ROWNUM = 1`,
      {
        phone: this.maybePhone(identifier),
        email: identifier.toLowerCase(),
        username: identifier,
      },
    );
    const user = rows[0];
    if (!user || !user.password_hash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(dto.password, user.password_hash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException(`Account is ${user.status.toLowerCase()}`);
    }

    // TOTP 2FA: if enabled, return a short-lived challenge token instead of tokens.
    const totpRows = await this.oracle.query<{ enabled: number }>(
      `SELECT enabled FROM user_totp WHERE user_id = :u`, { u: user.id });
    if (totpRows[0] && Number(totpRows[0].enabled) === 1) {
      const twoFactorToken = await this.jwt.signAsync(
        { sub: user.id, type: '2fa' },
        { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: 300 },
      );
      await this.recordLogin(user.id, device, 'PASSWORD_2FA_PENDING');
      return { requiresTwoFactor: true, twoFactorToken };
    }

    await this.recordLogin(user.id, device, 'PASSWORD');
    return this.issueTokens(user.id, device);
  }

  async twoFactorLogin(twoFactorToken: string, otpCode: string, device?: DeviceInfoDto) {
    let payload: { sub: number; type: string };
    try {
      payload = await this.jwt.verifyAsync(twoFactorToken, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired two-factor challenge');
    }
    if (payload.type !== '2fa') throw new UnauthorizedException('Invalid token type');
    const rows = await this.oracle.query<{ secret: string; enabled: number }>(
      `SELECT secret, enabled FROM user_totp WHERE user_id = :u`, { u: payload.sub });
    const t = rows[0];
    if (!t || Number(t.enabled) !== 1 || !verifyTotp(t.secret, otpCode)) {
      throw new UnauthorizedException('Invalid authenticator code');
    }
    await this.recordLogin(payload.sub, device, 'TWO_FACTOR');
    return this.issueTokens(payload.sub, device);
  }

  async twoFactorSetup(userId: number) {
    const existing = await this.oracle.query<{ secret: string; enabled: number }>(
      `SELECT secret, enabled FROM user_totp WHERE user_id = :u`, { u: userId });
    if (existing[0] && Number(existing[0].enabled) === 1) {
      throw new ConflictException('Two-factor authentication already enabled');
    }
    const secret = generateSecret();
    await this.oracle.execute(
      `MERGE INTO user_totp t USING (SELECT :u AS user_id FROM dual) s ON (t.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET secret = :sec, enabled = 0
       WHEN NOT MATCHED THEN INSERT (user_id, secret, enabled, created_at) VALUES (:u, :sec, 0, SYSTIMESTAMP)`,
      { u: userId, sec: secret });
    const me = await this.oracle.query<{ username: string; phone: string; email: string }>(
      `SELECT username, phone, email FROM users WHERE id = :u`, { u: userId });
    const account = me[0]?.username ?? me[0]?.phone ?? me[0]?.email ?? String(userId);
    return { secret, otpauthUrl: otpauthUrl(secret, account), enabled: false };
  }

  async twoFactorEnable(userId: number, code: string) {
    const rows = await this.oracle.query<{ secret: string }>(
      `SELECT secret FROM user_totp WHERE user_id = :u`, { u: userId });
    const t = rows[0];
    if (!t) throw new BadRequestException('Run 2FA setup first');
    if (!verifyTotp(t.secret, code)) throw new BadRequestException('Invalid authenticator code');
    await this.oracle.execute(
      `UPDATE user_totp SET enabled = 1 WHERE user_id = :u`, { u: userId });
    return { enabled: true };
  }

  async twoFactorDisable(userId: number, codeOrPassword: string) {
    const rows = await this.oracle.query<{ secret: string; enabled: number }>(
      `SELECT secret, enabled FROM user_totp WHERE user_id = :u`, { u: userId });
    const t = rows[0];
    if (!t || Number(t.enabled) !== 1) throw new BadRequestException('2FA is not enabled');
    const ok = verifyTotp(t.secret, codeOrPassword);
    if (!ok) {
      // also accept account password as a fallback proof
      const u = await this.oracle.query<{ password_hash: string | null }>(
        `SELECT password_hash FROM users WHERE id = :u`, { u: userId });
      if (!u[0]?.password_hash || !(await bcrypt.compare(codeOrPassword, u[0].password_hash))) {
        throw new UnauthorizedException('Invalid code or password');
      }
    }
    await this.oracle.execute(`DELETE FROM user_totp WHERE user_id = :u`, { u: userId });
    return { enabled: false };
  }

  async twoFactorStatus(userId: number) {
    const rows = await this.oracle.query<{ enabled: number }>(
      `SELECT enabled FROM user_totp WHERE user_id = :u`, { u: userId });
    return { enabled: !!rows[0] && Number(rows[0].enabled) === 1 };
  }

  // ---------- Password reset ----------
  async forgotPassword(phone: string) {
    const normalized = this.normalizePhone(phone);
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE phone = :p AND deleted_at IS NULL`, { p: normalized });
    if (!rows[0]) {
      // Don't reveal whether the phone exists
      return { sent: true };
    }
    await this.otp.generateAndSend(normalized, 'RESET_PASSWORD');
    return { sent: true };
  }

  async resetPassword(phone: string, otpCode: string, newPassword: string) {
    if (!/^[A-Za-z0-9!@#$%^&*()_+\-=]{8,72}$/.test(newPassword)) {
      throw new BadRequestException('Password must be 8-72 characters');
    }
    const normalized = this.normalizePhone(phone);
    const valid = await this.otp.verify(normalized, otpCode, 'RESET_PASSWORD');
    if (!valid) throw new BadRequestException('Invalid or expired OTP');
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE phone = :p AND deleted_at IS NULL`, { p: normalized });
    if (!rows[0]) throw new BadRequestException('No account for this phone');
    const hash = await bcrypt.hash(newPassword, 10);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE users SET password_hash = :h, updated_at = SYSDATE WHERE id = :id`,
        { h: hash, id: rows[0].id });
      await conn.execute(
        `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE user_id = :id AND revoked_at IS NULL`,
        { id: rows[0].id });
    });
    return { reset: true };
  }

  // ---------- Email password reset ----------
  private normalizeEmail(email: string): string {
    return (email || '').trim().toLowerCase();
  }

  async forgotPasswordEmail(email: string) {
    const normalized = this.normalizeEmail(email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
      return { sent: true }; // generic — don't reveal invalid vs nonexistent
    }
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(email) = :e AND deleted_at IS NULL`, { e: normalized });
    if (!rows[0]) return { sent: true }; // account-enumeration protection
    try {
      await this.otp.generateAndSend(normalized, 'RESET_PASSWORD', 'EMAIL');
    } catch {
      // Sanitized failure log — never expose OTP, email content, or SMTP details.
      this.logger.warn(`Email OTP delivery failed for a registered account (SMTP unavailable/error)`);
      // OTP row exists but is undeliverable — nobody can use it. Still generic response.
    }
    return { sent: true };
  }

  async resetPasswordEmail(email: string, otpCode: string, newPassword: string) {
    if (!/^[A-Za-z0-9!@#$%^&*()_+\-=]{8,72}$/.test(newPassword)) {
      throw new BadRequestException('Password must be 8-72 characters');
    }
    const normalized = this.normalizeEmail(email);
    const valid = await this.otp.verify(normalized, otpCode, 'RESET_PASSWORD', 'EMAIL');
    if (!valid) throw new BadRequestException('Invalid or expired OTP');
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(email) = :e AND deleted_at IS NULL`, { e: normalized });
    if (!rows[0]) throw new BadRequestException('No account for this email');
    const hash = await bcrypt.hash(newPassword, 10);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE users SET password_hash = :h, updated_at = SYSDATE WHERE id = :id`,
        { h: hash, id: rows[0].id });
      await conn.execute(
        `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE user_id = :id AND revoked_at IS NULL`,
        { id: rows[0].id });
    });
    return { reset: true };
  }

  // ---------- Sessions ----------
  async sessions(userId: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, device_id AS deviceId, created_at AS createdAt, expires_at AS expiresAt
       FROM refresh_tokens
       WHERE user_id = :u AND revoked_at IS NULL AND expires_at > SYSDATE
       ORDER BY id DESC`,
      { u: userId });
    return rows.map((r) => ({
      id: r.id ?? r.ID,
      deviceId: r.deviceid ?? r.DEVICEID ?? r.deviceId ?? null,
      createdAt: r.createdat ?? r.CREATEDAT ?? r.createdAt,
      expiresAt: r.expiresat ?? r.EXPIRESAT ?? r.expiresAt,
    }));
  }

  async revokeSession(userId: number, sessionId: number) {
    await this.oracle.execute(
      `UPDATE refresh_tokens SET revoked_at = SYSDATE
       WHERE id = :id AND user_id = :u AND revoked_at IS NULL`,
      { id: sessionId, u: userId });
    return { revoked: true };
  }

  async revokeOtherSessions(userId: number, keepTokenHash?: string) {
    await this.oracle.execute(
      `UPDATE refresh_tokens SET revoked_at = SYSDATE
       WHERE user_id = :u AND revoked_at IS NULL AND (:keep IS NULL OR token_hash != :keep)`,
      { u: userId, keep: keepTokenHash ?? null });
    return { revoked: true };
  }

  // ---------- Account deactivation ----------
  async deactivate(userId: number, password: string) {
    const rows = await this.oracle.query<{ password_hash: string | null }>(
      `SELECT password_hash FROM users WHERE id = :u AND deleted_at IS NULL`, { u: userId });
    const u = rows[0];
    if (!u?.password_hash || !(await bcrypt.compare(password, u.password_hash))) {
      throw new UnauthorizedException('Password is incorrect');
    }
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE users SET status = 'DEACTIVATED', updated_at = SYSDATE WHERE id = :id`, { id: userId });
      await conn.execute(
        `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE user_id = :id AND revoked_at IS NULL`, { id: userId });
    });
    return { deactivated: true };
  }

  // ---------- Trusted devices (biometric-ready device binding) ----------
  async trustDevice(userId: number, deviceId: string, label?: string) {
    if (!deviceId) throw new BadRequestException('deviceId required');
    await this.oracle.execute(
      `MERGE INTO trusted_devices d USING (SELECT :u AS user_id, :did AS device_id FROM dual) s
       ON (d.user_id = s.user_id AND d.device_id = s.device_id)
       WHEN MATCHED THEN UPDATE SET d.label = :label, d.trusted_at = SYSTIMESTAMP, d.revoked_at = NULL
       WHEN NOT MATCHED THEN INSERT (id, user_id, device_id, label, trusted_at)
            VALUES (trusted_devices_seq.NEXTVAL, :u, :did, :label, SYSTIMESTAMP)`,
      { u: userId, did: deviceId, label: label ?? null });
    return { trusted: true };
  }

  async trustedDevices(userId: number) {
    return this.oracle.query(
      `SELECT id, device_id AS deviceId, label, trusted_at AS trustedAt, last_used_at AS lastUsedAt
       FROM trusted_devices WHERE user_id = :u AND revoked_at IS NULL ORDER BY id DESC`,
      { u: userId });
  }

  async revokeTrustedDevice(userId: number, id: number) {
    await this.oracle.execute(
      `UPDATE trusted_devices SET revoked_at = SYSTIMESTAMP WHERE id = :id AND user_id = :u`,
      { id, u: userId });
    return { revoked: true };
  }

  async isTrustedDevice(userId: number, deviceId?: string): Promise<boolean> {
    if (!deviceId) return false;
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM trusted_devices WHERE user_id = :u AND device_id = :d AND revoked_at IS NULL`,
      { u: userId, d: deviceId });
    return rows.length > 0;
  }

  async refresh(refreshToken: string) {
    let payload: { sub: number; jti: string; type: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (payload.type !== 'refresh') throw new UnauthorizedException('Invalid token type');

    const tokenHash = this.hashToken(refreshToken);
    const rows = await this.oracle.query<{ id: number; expires_at: Date; revoked_at: Date | null }>(
      `SELECT id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = :hash`,
      { hash: tokenHash },
    );
    const stored = rows[0];
    if (!stored || stored.revoked_at || new Date(stored.expires_at).getTime() < Date.now()) {
      throw new UnauthorizedException('Refresh token expired or revoked');
    }

    // Rotate: revoke old, issue new
    await this.oracle.execute(
      `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE id = :id`,
      { id: stored.id },
    );
    return this.issueTokens(payload.sub);
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    await this.oracle.execute(
      `UPDATE refresh_tokens SET revoked_at = SYSDATE WHERE token_hash = :hash AND revoked_at IS NULL`,
      { hash: tokenHash },
    );
    return { loggedOut: true };
  }

  async issueTokens(userId: number, device?: DeviceInfoDto): Promise<TokenPair & { userId: number }> {
    const accessTtl = Number(this.config.get('JWT_ACCESS_TTL') ?? 900);
    const refreshTtl = Number(this.config.get('JWT_REFRESH_TTL') ?? 604800);
    const jti = randomBytes(16).toString('hex');

    const accessToken = await this.jwt.signAsync(
      { sub: userId, type: 'access' },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: accessTtl,
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, type: 'refresh', jti },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: refreshTtl,
      },
    );

    await this.oracle.execute(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, device_id, expires_at, created_at)
       VALUES (refresh_tokens_seq.NEXTVAL, :userId, :hash, :deviceId,
               SYSDATE + NUMTODSINTERVAL(:ttl, 'SECOND'), SYSDATE)`,
      { userId, hash: this.hashToken(refreshToken), deviceId: device?.deviceId ?? null, ttl: refreshTtl },
    );

    if (device?.deviceId) {
      await this.oracle.execute(
        `MERGE INTO user_devices d
         USING (SELECT :userId AS user_id, :deviceId AS device_id FROM dual) s
         ON (d.user_id = s.user_id AND d.device_id = s.device_id)
         WHEN MATCHED THEN UPDATE SET d.last_seen_at = SYSDATE, d.updated_at = SYSDATE,
              d.device_name = :deviceName, d.platform = :platform
         WHEN NOT MATCHED THEN INSERT (id, user_id, device_id, device_name, platform, last_seen_at, created_at, updated_at)
              VALUES (user_devices_seq.NEXTVAL, :userId, :deviceId, :deviceName, :platform, SYSDATE, SYSDATE, SYSDATE)`,
        {
          userId,
          deviceId: device.deviceId,
          deviceName: device.deviceName ?? null,
          platform: device.platform ?? null,
        },
      );
    }

    return { userId, accessToken, refreshToken, expiresIn: accessTtl };
  }

  private async recordLogin(userId: number, device: DeviceInfoDto | undefined, method: string) {
    try {
      await this.oracle.execute(
        `INSERT INTO login_history (id, user_id, device_id, device_name, platform, ip_address, login_method, success, created_at)
         VALUES (login_history_seq.NEXTVAL, :userId, :deviceId, :deviceName, :platform, :ip, :method, 1, SYSDATE)`,
        {
          userId,
          deviceId: device?.deviceId ?? null,
          deviceName: device?.deviceName ?? null,
          platform: device?.platform ?? null,
          ip: null,
          method,
        },
      );
    } catch (err) {
      this.logger.warn(`Failed to record login history: ${(err as Error).message}`);
    }
  }

  private async assignRole(userId: number, roleCode: string) {
    await this.oracle.execute(
      `MERGE INTO user_roles ur
       USING (SELECT :userId AS user_id, r.id AS role_id FROM roles r WHERE r.code = :roleCode AND r.deleted_at IS NULL) s
       ON (ur.user_id = s.user_id AND ur.role_id = s.role_id)
       WHEN NOT MATCHED THEN INSERT (id, user_id, role_id, created_at)
            VALUES (user_roles_seq.NEXTVAL, s.user_id, s.role_id, SYSDATE)`,
      { userId, roleCode },
    );
  }

  private maybePhone(identifier: string): string | null {
    const digits = identifier.replace(/\D/g, '');
    if (/^\+?880?1[3-9]\d{8}$/.test(identifier) || /^01[3-9]\d{8}$/.test(digits)) {
      return this.normalizePhone(identifier);
    }
    return null;
  }

  private async generateUsername(name: string | undefined, fallback: string): Promise<string> {
    const base = (name ?? fallback)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 20) || 'user';
    for (let i = 0; i < 10; i++) {
      const candidate = i === 0 ? base : `${base}${randomBytes(2).toString('hex')}`;
      const rows = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM users WHERE username = :u`,
        { u: candidate },
      );
      if (Number(rows[0].c) === 0) return candidate;
    }
    return `${base}${Date.now()}`.slice(0, 30);
  }
}
