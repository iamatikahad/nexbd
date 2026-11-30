import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomInt } from 'crypto';
import { OracleService } from '../../database/oracle.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }

  async generateAndSend(phone: string, purpose = 'REGISTER', channel: 'PHONE' | 'EMAIL' = 'PHONE'): Promise<void> {

    const otp = randomInt(100000, 999999).toString();
    const ttl = this.config.get<number>('OTP_TTL_SECONDS', 300);

    // Invalidate previous unused OTPs for this identifier+channel+purpose
    await this.oracle.execute(
      `UPDATE otp_codes SET used_at = SYSDATE, updated_at = SYSDATE
       WHERE phone = :phone AND channel = :channel AND purpose = :purpose AND used_at IS NULL`,
      { phone, channel, purpose },
    );

    await this.oracle.execute(
      `INSERT INTO otp_codes (id, phone, channel, otp_hash, purpose, expires_at, attempts, created_at, updated_at)
       VALUES (otp_codes_seq.NEXTVAL, :phone, :channel, :otpHash, :purpose,
               SYSDATE + NUMTODSINTERVAL(:ttl, 'SECOND'), 0, SYSDATE, SYSDATE)`,
      { phone, channel, otpHash: this.hashOtp(otp), purpose, ttl },
    );

    await this.deliver(phone, otp, channel);
  }

  private async deliver(phone: string, otp: string, channel: 'PHONE' | 'EMAIL' = 'PHONE'): Promise<void> {
    if (channel === 'EMAIL') {
      await this.mail.sendOtp(phone, otp);
      return;
    }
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
      // Dev convenience: OTP is intentionally NOT logged or returned.
      // Use a real SMS gateway or test via direct DB verification.
      this.logger.log(`[DEV OTP] phone=${phone} generated (delivery skipped — no SMS gateway)`);
      return;
    }
    this.logger.error(`OTP generated for ${phone} but no SMS gateway is configured`);
    throw new Error('SMS gateway not configured; cannot deliver OTP');
  }

  async verify(phone: string, otp: string, purpose = 'REGISTER', channel: 'PHONE' | 'EMAIL' = 'PHONE'): Promise<boolean> {
    const rows = await this.oracle.query<{ id: number; otp_hash: string; attempts: number; expires_at: Date }>(
      `SELECT id, otp_hash, attempts, expires_at FROM otp_codes
       WHERE phone = :phone AND channel = :channel AND purpose = :purpose AND used_at IS NULL
       ORDER BY id DESC FETCH FIRST 1 ROWS ONLY`,
      { phone, channel, purpose },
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
