import { Injectable } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const THEMES = ['light', 'dark', 'auto'];
const LANGUAGES = ['en', 'bn'];
const FONT_SIZES = ['small', 'medium', 'large'];

@Injectable()
export class SettingsService {
  constructor(private readonly oracle: OracleService) {}

  private defaults() {
    return { language: 'en', theme: 'light', fontSize: 'medium', reducedMotion: false, highContrast: false, readReceipts: true };
  }

  async get(me: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT * FROM user_settings WHERE user_id = :u`, { u: me.id });
    const r = rows[0];
    if (!r) return this.defaults();
    return {
      language: r.language ?? 'en',
      theme: r.theme ?? 'light',
      fontSize: r.font_size ?? 'medium',
      reducedMotion: Number(r.reduced_motion) === 1,
      highContrast: Number(r.high_contrast) === 1,
      readReceipts: r.read_receipts === undefined || r.read_receipts === null ? true : Number(r.read_receipts) === 1,
    };
  }

  async update(me: AuthUser, body: Record<string, unknown>) {
    const d = this.defaults();
    const language = LANGUAGES.includes(String(body.language)) ? String(body.language) : d.language;
    const theme = THEMES.includes(String(body.theme)) ? String(body.theme) : d.theme;
    const fontSize = FONT_SIZES.includes(String(body.fontSize)) ? String(body.fontSize) : d.fontSize;
    const reducedMotion = body.reducedMotion ? 1 : 0;
    const highContrast = body.highContrast ? 1 : 0;
    const readReceipts = body.readReceipts === undefined ? null : (body.readReceipts ? 1 : 0);
    await this.oracle.execute(
      `MERGE INTO user_settings s USING (SELECT :u AS user_id FROM dual) x ON (s.user_id = x.user_id)
       WHEN MATCHED THEN UPDATE SET language = :lang, theme = :theme, font_size = :fs,
            reduced_motion = :rm, high_contrast = :hc,
            read_receipts = NVL(:rr, read_receipts), updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (user_id, language, theme, font_size, reduced_motion, high_contrast, read_receipts, updated_at)
            VALUES (:u, :lang, :theme, :fs, :rm, :hc, NVL(:rr, 1), SYSTIMESTAMP)`,
      { u: me.id, lang: language, theme, fs: fontSize, rm: reducedMotion, hc: highContrast, rr: readReceipts },
    );
    return this.get(me);
  }
}
