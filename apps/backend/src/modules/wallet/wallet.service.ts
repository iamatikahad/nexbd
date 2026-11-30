import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';

const TX_TYPES = ['TOPUP', 'SEND', 'RECEIVE', 'WITHDRAW', 'PAYMENT', 'REFUND', 'ADJUSTMENT'] as const;

@Injectable()
export class WalletService {
  constructor(
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  private async getOrCreateWallet(userId: number) {
    const rows = await this.oracle.query<{ balance_bdt: number; pin_hash: string | null; daily_send_limit_bdt: number }>(
      `SELECT balance_bdt, pin_hash, daily_send_limit_bdt FROM wallet_accounts WHERE user_id = :u`,
      { u: userId },
    );
    if (rows[0]) return rows[0];
    await this.oracle.execute(
      `INSERT INTO wallet_accounts (user_id) VALUES (:u)`, { u: userId });
    return { balance_bdt: 0, pin_hash: null, daily_send_limit_bdt: 50000 };
  }

  async overview(me: AuthUser) {
    const w = await this.getOrCreateWallet(me.id);
    const today = await this.oracle.query<{ s: number }>(
      `SELECT NVL(SUM(amount_bdt),0) AS s FROM wallet_transactions
       WHERE wallet_user_id = :u AND type = 'SEND' AND status = 'COMPLETED'
         AND created_at >= TRUNC(SYSDATE)`,
      { u: me.id },
    );
    return {
      balanceBdt: Number(w.balance_bdt),
      pinSet: !!w.pin_hash,
      dailySendLimitBdt: Number(w.daily_send_limit_bdt),
      sentTodayBdt: Number(today[0].s),
      currency: 'BDT',
    };
  }

  async setPin(me: AuthUser, pin: string, currentPin?: string) {
    if (!/^\d{4,6}$/.test(pin)) throw new BadRequestException('PIN must be 4-6 digits');
    const w = await this.getOrCreateWallet(me.id);
    if (w.pin_hash) {
      if (!currentPin || !(await bcrypt.compare(currentPin, w.pin_hash))) {
        throw new UnauthorizedException('Current PIN is incorrect');
      }
    }
    const hash = await bcrypt.hash(pin, 10);
    await this.oracle.execute(
      `UPDATE wallet_accounts SET pin_hash = :h, updated_at = SYSTIMESTAMP WHERE user_id = :u`,
      { h: hash, u: me.id },
    );
    return { pinSet: true };
  }

  private async requirePin(me: AuthUser, pin: string) {
    const w = await this.getOrCreateWallet(me.id);
    if (!w.pin_hash) throw new BadRequestException('Wallet PIN not set');
    if (!(await bcrypt.compare(pin, w.pin_hash))) {
      throw new UnauthorizedException('Incorrect wallet PIN');
    }
  }

  /** Sandbox top-up: credits the wallet. Real money-in requires a payment provider. */
  async topup(me: AuthUser, amountBdt: number, note?: string) {
    if (!amountBdt || amountBdt <= 0 || amountBdt > 1_000_000) {
      throw new BadRequestException('Invalid amount');
    }
    const devMode = this.config.get('OTP_DEV_MODE', 'true') === 'true' &&
      this.config.get('NODE_ENV', 'development') !== 'production';
    if (!devMode) {
      throw new BadRequestException('Top-up requires a configured payment provider');
    }
    return this.postTransaction(me.id, 'TOPUP', amountBdt, { note: note ?? 'Sandbox top-up' });
  }

  async send(me: AuthUser, input: { toUserId?: number; toPhone?: string; amountBdt: number; pin: string; note?: string }) {
    if (!input.amountBdt || input.amountBdt <= 0) throw new BadRequestException('Invalid amount');
    await this.requirePin(me, input.pin);

    let recipientId = input.toUserId;
    if (!recipientId && input.toPhone) {
      const rows = await this.oracle.query<{ id: number }>(
        `SELECT id FROM users WHERE phone = :p AND deleted_at IS NULL`,
        { p: this.normalizeBdPhone(input.toPhone) },
      );
      recipientId = rows[0]?.id;
    }
    if (!recipientId) throw new NotFoundException('Recipient not found');
    if (recipientId === me.id) throw new BadRequestException('Cannot send to yourself');

    const w = await this.getOrCreateWallet(me.id);
    const sentToday = await this.oracle.query<{ s: number }>(
      `SELECT NVL(SUM(amount_bdt),0) AS s FROM wallet_transactions
       WHERE wallet_user_id = :u AND type = 'SEND' AND status = 'COMPLETED'
         AND created_at >= TRUNC(SYSDATE)`,
      { u: me.id },
    );
    if (Number(sentToday[0].s) + input.amountBdt > Number(w.daily_send_limit_bdt)) {
      throw new BadRequestException('Daily send limit exceeded');
    }

    const result = await this.oracle.transaction(async (conn) => {
      const sender = await conn.execute<{ balance_bdt: number }>(
        `SELECT balance_bdt FROM wallet_accounts WHERE user_id = :u FOR UPDATE`,
        { u: me.id },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      const bal = Number(sender.rows?.[0]?.BALANCE_BDT ?? sender.rows?.[0]?.balance_bdt ?? 0);
      if (bal < input.amountBdt) throw new BadRequestException('Insufficient balance');

      await conn.execute(
        `UPDATE wallet_accounts SET balance_bdt = balance_bdt - :amtv, updated_at = SYSTIMESTAMP WHERE user_id = :u`,
        { amtv: input.amountBdt, u: me.id },
      );
      // ensure recipient wallet exists
      await conn.execute(
        `MERGE INTO wallet_accounts w USING (SELECT :u AS user_id FROM dual) s ON (w.user_id = s.user_id)
         WHEN NOT MATCHED THEN INSERT (user_id) VALUES (:u)`,
        { u: recipientId },
      );
      await conn.execute(
        `UPDATE wallet_accounts SET balance_bdt = balance_bdt + :amtv, updated_at = SYSTIMESTAMP WHERE user_id = :u`,
        { amtv: input.amountBdt, u: recipientId },
      );

      const mkTx = async (uid: number, type: string, sign: number, note: string) => {
        const nb = await conn.execute<{ balance_bdt: number }>(
          `SELECT balance_bdt FROM wallet_accounts WHERE user_id = :u`, { u: uid },
          { outFormat: oracledb.OUT_FORMAT_OBJECT });
        const after = Number(nb.rows?.[0]?.BALANCE_BDT ?? nb.rows?.[0]?.balance_bdt ?? 0);
        await conn.execute(
          `INSERT INTO wallet_transactions (id, wallet_user_id, counterparty_id, type, amount_bdt, balance_after_bdt, ref_type, note, status, created_at)
           VALUES (wallet_tx_seq.NEXTVAL, :wuid, :cpid, :ttype, :amtv, :balAfter, 'WALLET', :ntv, 'COMPLETED', SYSTIMESTAMP)`,
          { wuid: uid, cpid: type === 'SEND' ? recipientId : me.id, ttype: type, amtv: sign * input.amountBdt, balAfter: after, ntv: note });
      };
      await mkTx(me.id, 'SEND', -1, input.note ?? 'Wallet transfer');
      await mkTx(recipientId, 'RECEIVE', 1, input.note ?? 'Wallet transfer');
      return { sent: input.amountBdt, to: recipientId };
    });

    this.notifications.create(recipientId, 'WALLET', 'Money received',
      `You received ৳${input.amountBdt}`, '/wallet').catch(() => undefined);
    return result;
  }

  /** Records a completed payment debit against the wallet (called by payments flow). */
  async debitForPayment(userId: number, amountBdt: number, paymentId: number) {
    return this.postTransaction(userId, 'PAYMENT', -amountBdt, {
      refType: 'PAYMENT', refId: paymentId, note: `Payment #${paymentId}`,
    });
  }

  private normalizeBdPhone(phone: string) {
    const p = phone.trim();
    if (p.startsWith('+')) return p;
    if (p.startsWith('880')) return `+${p}`;
    if (p.startsWith('0')) return `+880${p.slice(1)}`;
    return `+880${p}`;
  }

  private async postTransaction(
    userId: number, type: string, amountBdt: number,
    opts: { counterpartyId?: number; refType?: string; refId?: number; note?: string; allowNegative?: boolean } = {},
  ) {
    if (!TX_TYPES.includes(type as (typeof TX_TYPES)[number])) throw new BadRequestException('Invalid transaction type');
    return this.oracle.transaction(async (conn) => {
      const w = await conn.execute<{ balance_bdt: number }>(
        `SELECT balance_bdt FROM wallet_accounts WHERE user_id = :u FOR UPDATE`,
        { u: userId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      let bal = Number(w.rows?.[0]?.BALANCE_BDT ?? w.rows?.[0]?.balance_bdt ?? 0);
      if (!w.rows?.length) {
        await conn.execute(`INSERT INTO wallet_accounts (user_id) VALUES (:u)`, { u: userId });
        bal = 0;
      }
      const after = bal + amountBdt;
      if (after < 0 && !opts.allowNegative) throw new BadRequestException('Insufficient balance');
      await conn.execute(
        `UPDATE wallet_accounts SET balance_bdt = :balAfter, updated_at = SYSTIMESTAMP WHERE user_id = :u`,
        { balAfter: after, u: userId },
      );
      await conn.execute(
        `INSERT INTO wallet_transactions (id, wallet_user_id, counterparty_id, type, amount_bdt, balance_after_bdt, ref_type, ref_id, note, status, created_at)
         VALUES (wallet_tx_seq.NEXTVAL, :wuid, :cpid, :ttype, :amtv, :balAfter, :rt, :rid, :ntv, 'COMPLETED', SYSTIMESTAMP)`,
        { wuid: userId, cpid: opts.counterpartyId ?? null, ttype: type, amtv: amountBdt, balAfter: after,
          rt: opts.refType ?? null, rid: opts.refId ?? null, ntv: opts.note ?? null },
      );
      return { type, amountBdt, balanceAfter: after };
    });
  }

  withdraw(me: AuthUser, amountBdt: number, pin: string, note?: string) {
    return this.requirePin(me, pin).then(() =>
      this.postTransaction(me.id, 'WITHDRAW', -amountBdt, { note: note ?? 'Withdrawal request' }),
    );
  }

  async transactions(me: AuthUser, opts: { limit?: number; type?: string } = {}) {
    const limit = Math.min(opts.limit ?? 50, 100);
    const typeFilter = opts.type && TX_TYPES.includes(opts.type as (typeof TX_TYPES)[number])
      ? 'AND type = :tt' : '';
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT t.id, t.type, t.amount_bdt AS amountBdt, t.balance_after_bdt AS balanceAfterBdt,
              t.ref_type AS refType, t.ref_id AS refId, t.note, t.status, t.created_at AS createdAt,
              u.display_name AS counterpartyName, u.username AS counterpartyUsername
       FROM wallet_transactions t
       LEFT JOIN users u ON u.id = t.counterparty_id
       WHERE t.wallet_user_id = :u ${typeFilter}
       ORDER BY t.id DESC FETCH FIRST :lim ROWS ONLY`,
      typeFilter ? { u: me.id, lim: limit, tt: opts.type } : { u: me.id, lim: limit },
    );
    const pick = (r: Record<string, unknown>, ...keys: string[]) =>
      keys.flatMap((k) => [r[k], r[k.toLowerCase()], r[k.toUpperCase()]]).find((v) => v !== undefined);
    return rows.map((r) => ({
      id: pick(r, 'id', 'ID'),
      type: pick(r, 'type', 'TYPE'),
      amountBdt: pick(r, 'amountBdt', 'AMOUNTBDT'),
      balanceAfterBdt: pick(r, 'balanceAfterBdt', 'BALANCEAFTERBDT'),
      refType: pick(r, 'refType', 'REFTYPE'),
      refId: pick(r, 'refId', 'REFID'),
      note: pick(r, 'note', 'NOTE'),
      status: pick(r, 'status', 'STATUS'),
      createdAt: pick(r, 'createdAt', 'CREATEDAT'),
      counterpartyName: pick(r, 'counterpartyName', 'COUNTERPARTYNAME'),
      counterpartyUsername: pick(r, 'counterpartyUsername', 'COUNTERPARTYUSERNAME'),
    }));
  }
}
