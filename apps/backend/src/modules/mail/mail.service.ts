import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.from = this.config.get<string>('SMTP_FROM', 'NexBD <no-reply@nexbd.local>');
  }

  private get host() { return this.config.get<string>('SMTP_HOST'); }
  private get port() { return this.config.get<number>('SMTP_PORT', 587); }
  private get secure() { return this.config.get<string>('SMTP_SECURE', 'false') === 'true'; }
  private get user() { return this.config.get<string>('SMTP_USER'); }
  private get pass() { return this.config.get<string>('SMTP_PASS'); }

  private configured() { return !!(this.host && this.user && this.pass); }

  private getTransport(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: this.host,
        port: this.port,
        secure: this.secure,           // false → STARTTLS upgrade on 587
        auth: { user: this.user!, pass: this.pass! },
        connectionTimeout: 15000,
        socketTimeout: 20000,
      });
    }
    return this.transporter;
  }

  async onModuleInit() {
    if (!this.configured()) {
      this.logger.warn('SMTP not configured — email OTP delivery disabled');
      return;
    }
    try {
      await this.getTransport().verify();
      this.logger.log('SMTP connection verified (STARTTLS)');
    } catch (e) {
      this.logger.error(`SMTP verification failed: ${(e as Error).message}`);
    }
  }

  async sendOtp(to: string, otp: string): Promise<void> {
    if (!this.configured()) throw new Error('SMTP not configured');
    const text = `Your NexBD password reset code is ${otp}. It expires in 5 minutes. Never share this code.`;
    const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Arial,sans-serif">
<div style="max-width:480px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
  <div style="background:linear-gradient(135deg,#5856D6,#3F3DC8);padding:24px;text-align:center">
    <div style="color:#fff;font-size:22px;font-weight:800">NexBD</div>
    <div style="color:rgba(255,255,255,.85);font-size:12px;margin-top:4px">Password Reset Verification</div>
  </div>
  <div style="padding:28px 24px;text-align:center">
    <div style="font-size:14px;color:#374151;margin-bottom:16px">Use this code to reset your password:</div>
    <div style="font-size:34px;font-weight:800;letter-spacing:8px;color:#111827;background:#f3f4f6;border-radius:10px;padding:14px 0">${otp}</div>
    <div style="font-size:12px;color:#6b7280;margin-top:16px">Expires in <b>5 minutes</b>. This code can be used once.</div>
    <div style="font-size:12px;color:#dc2626;margin-top:12px">Never share this code with anyone. NexBD staff will never ask for it.</div>
  </div>
  <div style="padding:14px 24px;background:#f9fafb;font-size:11px;color:#9ca3af;text-align:center">
    Questions? Contact support@nexbd.app<br/>© NexBD — Bangladesh's Super App
  </div>
</div></body></html>`;
    try {
      await this.getTransport().sendMail({ from: this.from, to, subject: 'NexBD Password Reset Verification Code', text, html });
    } catch (e) {
      this.logger.error(`SMTP send failed to ${to}: ${(e as Error).message}`);
      throw new Error('Email delivery failed');
    }
  }
}
