import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomInt } from 'crypto';
import { OracleService } from '../../database/oracle.service';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
  ) {}

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }

  async generateAndSend(phone: string, purpose = 'REGISTER'): Promise<string | null> {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    const devMode = this.config.get('OTP_DEV_MODE', 'true') === 'true';
    if (nodeEnv === 'production' && devMode) {
      throw new Error('OTP_DEV_MODE must not be enabled when NODE_ENV=production');
    }

    const otp = randomInt(100000, 999999).toString();
    const ttl = this.config.get<number>('OTP_TTL_SECONDS', 300);

    // Invalidate previous unused OTPs for this phone+purpose
    await this.oracle.execute(
      `UPDATE otp_codes SET used_at = SYSDATE, updated_at = SYSDATE
       WHERE phone = :phone AND purpose = :purpose AND used_at IS NULL`,
      { phone, purpose },
    );

    await this.oracle.execute(
      `INSERT INTO otp_codes (id, phone, otp_hash, purpose, expires_at, attempts, created_at, updated_at)
       VALUES (otp_codes_seq.NEXTVAL, :phone, :otpHash, :purpose,
               SYSDATE + NUMTODSINTERVAL(:ttl, 'SECOND'), 0, SYSDATE, SYSDATE)`,
      { phone, otpHash: this.hashOtp(otp), purpose, ttl },
    );

    await this.deliver(phone, otp);

    // Dev mode: expose OTP in API response for local testing only.
    return devMode && nodeEnv !== 'production' ? otp : null;
  }

  private async deliver(phone: string, otp: string): Promise<void> {
    const gatewayUrl = this.config.get<string>('SMS_GATEWAY_URL');
    const gatewayKey = this.config.get<string>('SMS_GATEWAY_API_KEY');
    const senderId = this.config.get<string>('SMS_GATEWAY_SENDER_ID', 'NexBD');
    if (gatewayUrl && gatewayKey) {
      const res = await fetch(gatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: gatewayKey,
          senderid: senderId,
          to: phone,
          message: `Your NexBD verification code is ${otp}. Valid for a limited time.`,
        }),
      });
      if (!res.ok) {
        this.logger.error(`SMS gateway rejected OTP for ${phone}: HTTP ${res.status}`);
        throw new Error('SMS gateway delivery failed');
      }
      return;
    }
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    const devMode = this.config.get('OTP_DEV_MODE', 'true') === 'true';
    if (devMode && nodeEnv !== 'production') {
      this.logger.log(`[DEV OTP] phone=${phone} otp=${otp} (no SMS gateway configured)`);
      return;
    }
    this.logger.error(`OTP generated for ${phone} but no SMS gateway is configured`);
    throw new Error('SMS gateway not configured; cannot deliver OTP');
  }

  async verify(phone: string, otp: string, purpose = 'REGISTER'): Promise<boolean> {
    const rows = await this.oracle.query<{ id: number; otp_hash: string; attempts: number; expires_at: Date }>(
      `SELECT id, otp_hash, attempts, expires_at FROM otp_codes
       WHERE phone = :phone AND purpose = :purpose AND used_at IS NULL
       ORDER BY id DESC FETCH FIRST 1 ROWS ONLY`,
      { phone, purpose },
    );
    const record = rows[0];
    if (!record) return false;
    if (new Date(record.expires_at).getTime() < Date.now()) return false;

    const maxAttempts = this.config.get<number>('OTP_MAX_ATTEMPTS', 5);
    if (record.attempts >= maxAttempts) return false;

    await this.oracle.execute(
      `UPDATE otp_codes SET attempts = attempts + 1, updated_at = SYSDATE WHERE id = :id`,
      { id: record.id },
    );

    if (record.otp_hash !== this.hashOtp(otp)) return false;

    await this.oracle.execute(
      `UPDATE otp_codes SET used_at = SYSDATE, updated_at = SYSDATE WHERE id = :id`,
      { id: record.id },
    );
    return true;
  }
}
