import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as oracledb from 'oracledb';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

export interface PaymentProviderAdapter {
  code: string;
  /** Create a payment intent; returns provider reference + instructions */
  createCharge(input: { paymentNumber: string; amountBdt: number; payerPhone?: string }): Promise<{
    providerRef: string;
    instructions: Record<string, unknown>;
  }>;
  /** Verify a callback/payload signature */
  verifyCallback(payload: string, signature: string): boolean;
}

/** Sandbox adapter used until real provider credentials/agreements are in place. */
class SandboxAdapter implements PaymentProviderAdapter {
  private readonly secret: string;
  constructor(public code: string, secret: string) { this.secret = secret; }
  async createCharge(input: { paymentNumber: string; amountBdt: number }) {
    return {
      providerRef: `SBX-${this.code}-${randomBytes(6).toString('hex').toUpperCase()}`,
      instructions: {
        sandbox: true,
        message: `${this.code} sandbox checkout. Confirm via /payments/:id/sandbox-confirm`,
        amount: input.amountBdt,
      },
    };
  }
  verifyCallback(payload: string, signature: string): boolean {
    // HMAC-SHA256 keyed by the server-side callback secret — unguessable without it.
    const expected = createHmac('sha256', this.secret).update(payload).digest('hex');
    if (signature.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  }
}

@Injectable()
export class PaymentsService {
  private readonly adapters = new Map<string, PaymentProviderAdapter>();
  private readonly callbackSecret: string;

  constructor(
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
  ) {
    // All providers run in sandbox mode until commercial credentials are configured.
    // Callback signatures are HMAC-SHA256 keyed by PAYMENT_CALLBACK_SECRET (falls back
    // to the JWT access secret, then a per-process random value in dev).
    this.callbackSecret =
      this.config.get<string>('PAYMENT_CALLBACK_SECRET') ||
      this.config.get<string>('JWT_ACCESS_SECRET') ||
      randomBytes(32).toString('hex');
    for (const code of ['BKASH', 'NAGAD', 'ROCKET', 'BANK', 'SANDBOX']) {
      this.adapters.set(code, new SandboxAdapter(code, this.callbackSecret));
    }
  }

  async listProviders() {
    return this.oracle.query(
      `SELECT id, code, name, is_active, is_sandbox FROM payment_providers ORDER BY id`,
    );
  }

  async initiate(
    me: AuthUser,
    input: { providerCode: string; amountBdt: number; orderId?: number; purpose?: string; idempotencyKey?: string; payerPhone?: string },
  ) {
    if (!input.amountBdt || input.amountBdt <= 0) throw new BadRequestException('Invalid amount');
    if (input.amountBdt > 10_000_000) throw new BadRequestException('Amount exceeds limit');

    const provider = await this.oracle.query<{ id: number; code: string; is_sandbox: number }>(
      `SELECT id, code, is_sandbox FROM payment_providers WHERE code = :code AND is_active = 1`,
      { code: input.providerCode.toUpperCase() },
    );
    if (!provider[0]) throw new BadRequestException('Unknown payment provider');

    // Idempotency: return existing payment for same key
    const idemKey = input.idempotencyKey ?? `auto-${me.id}-${Date.now()}`;
    const existing = await this.oracle.query<{ id: number; status: string; payment_number: string }>(
      `SELECT id, status, payment_number FROM payments WHERE idempotency_key = :k`,
      { k: idemKey },
    );
    if (existing[0] && existing[0].status !== 'FAILED') {
      return { payment: existing[0], reused: true };
    }

    const paymentNumber = `PAY-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const adapter = this.adapters.get(provider[0].code) ?? new SandboxAdapter(provider[0].code, this.callbackSecret);
    const charge = await adapter.createCharge({
      paymentNumber, amountBdt: input.amountBdt, payerPhone: input.payerPhone,
    });

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO payments (id, payment_number, payer_id, provider_id, order_id, purpose,
           amount_bdt, status, provider_ref, idempotency_key, created_at, updated_at)
         VALUES (payments_seq.NEXTVAL, :num, :payer, :prov, :ord, :purpose,
           :amount, 'INITIATED', :pref, :idem, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          num: paymentNumber, payer: me.id, prov: provider[0].id, ord: input.orderId ?? null,
          purpose: input.purpose ?? 'ORDER', amount: input.amountBdt,
          pref: charge.providerRef, idem: idemKey,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });

    return {
      payment: { id, paymentNumber, amountBdt: input.amountBdt, status: 'INITIATED', providerRef: charge.providerRef },
      checkout: charge.instructions,
      sandbox: provider[0].is_sandbox === 1,
    };
  }

  /** Sandbox-only confirmation endpoint for local development. */
  async sandboxConfirm(me: AuthUser, paymentId: number) {
    const p = await this.getOwnedPayment(me, paymentId);
    if (p.status === 'PAID') return { status: 'PAID', alreadyPaid: true };
    if (p.status !== 'INITIATED') throw new BadRequestException(`Cannot confirm payment in status ${p.status}`);
    await this.markPaid(paymentId, `sandbox-confirm-${Date.now()}`);
    return { status: 'PAID' };
  }

  async fail(me: AuthUser, paymentId: number, reason?: string) {
    await this.oracle.execute(
      `UPDATE payments SET status = 'FAILED', failed_at = SYSTIMESTAMP, failure_reason = :reason, updated_at = SYSTIMESTAMP
       WHERE id = :id AND payer_id = :u AND status = 'INITIATED'`,
      { reason: reason ?? 'user_cancelled', id: paymentId, u: me.id },
    );
    return { status: 'FAILED' };
  }

  /** Provider webhook/callback — signature must verify. */
  async handleCallback(providerCode: string, payload: string, signature: string) {
    const adapter = this.adapters.get(providerCode.toUpperCase());
    if (!adapter) throw new BadRequestException('Unknown provider');
    if (!adapter.verifyCallback(payload, signature)) {
      await this.oracle.execute(
        `INSERT INTO payment_callbacks (id, provider_code, payload, signature_valid, processed, received_at)
         VALUES (payment_callbacks_seq.NEXTVAL, :code, :payload, 0, 0, SYSTIMESTAMP)`,
        { code: providerCode, payload: payload.slice(0, 4000) },
      );
      throw new BadRequestException('Invalid callback signature');
    }

    let parsed: {
      paymentId?: number; paymentNumber?: string; status?: string;
      amountBdt?: number; currency?: string; providerRef?: string;
    };
    try {
      parsed = JSON.parse(payload);
    } catch {
      throw new BadRequestException('Invalid callback payload');
    }

    const rows = await this.oracle.query<{
      id: number; status: string; amount_bdt: number; provider_ref: string; payer_id: number;
    }>(
      `SELECT id, status, amount_bdt, provider_ref, payer_id FROM payments
       WHERE (:pid IS NOT NULL AND id = :pid) OR payment_number = :num`,
      { pid: parsed.paymentId ?? null, num: parsed.paymentNumber ?? '' },
    );
    const payment = rows[0];
    if (!payment) throw new NotFoundException('Payment not found');

    // Replay protection: an identical already-processed callback is a no-op.
    const storedPayload = payload.slice(0, 4000);
    const dup = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM payment_callbacks
       WHERE provider_code = :code AND DBMS_LOB.SUBSTR(payload, 4000) = :payload AND processed = 1`,
      { code: providerCode, payload: storedPayload },
    );
    if (Number(dup[0].c) > 0) return { received: true, duplicate: true };

    // Verify callback claims against the stored payment — a valid signature must
    // not be able to mark the wrong amount/currency/reference as paid.
    const mismatches: string[] = [];
    if (parsed.amountBdt != null && Number(parsed.amountBdt) !== Number(payment.amount_bdt)) {
      mismatches.push('amount');
    }
    if (parsed.currency != null && String(parsed.currency).toUpperCase() !== 'BDT') {
      mismatches.push('currency');
    }
    if (parsed.providerRef != null && parsed.providerRef !== payment.provider_ref) {
      mismatches.push('provider_ref');
    }
    if (mismatches.length > 0) {
      await this.oracle.execute(
        `INSERT INTO payment_callbacks (id, payment_id, provider_code, payload, signature_valid, processed, received_at)
         VALUES (payment_callbacks_seq.NEXTVAL, :pid, :code, :payload, 1, 0, SYSTIMESTAMP)`,
        { pid: payment.id, code: providerCode, payload: storedPayload },
      );
      throw new BadRequestException(`Callback field mismatch: ${mismatches.join(', ')}`);
    }

    await this.oracle.execute(
      `INSERT INTO payment_callbacks (id, payment_id, provider_code, payload, signature_valid, processed, received_at)
       VALUES (payment_callbacks_seq.NEXTVAL, :pid, :code, :payload, 1, 1, SYSTIMESTAMP)`,
      { pid: payment.id, code: providerCode, payload: storedPayload },
    );

    if (parsed.status === 'SUCCESS' || parsed.status === 'PAID') {
      await this.markPaid(payment.id, providerCode);
    } else if (parsed.status === 'FAILED') {
      await this.oracle.execute(
        `UPDATE payments SET status = 'FAILED', failed_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
         WHERE id = :id AND status IN ('INITIATED','PENDING')`,
        { id: payment.id },
      );
    }
    return { received: true };
  }

  private async markPaid(paymentId: number, source: string) {
    await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `UPDATE payments SET status = 'PAID', paid_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
         WHERE id = :id AND status = 'INITIATED'`,
        { id: paymentId },
      );
      if (r.rowsAffected === 0) return; // already processed — idempotent
      // If linked to an order, confirm it
      const p = await conn.execute<{ order_id: number | null }>(
        `SELECT order_id FROM payments WHERE id = :id`,
        { id: paymentId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      const orderId = p.rows?.[0]?.ORDER_ID ?? p.rows?.[0]?.order_id;
      if (orderId) {
        await conn.execute(
          `UPDATE orders SET status = 'CONFIRMED', updated_at = SYSTIMESTAMP WHERE id = :oid AND status = 'PENDING'`,
          { oid: orderId },
        );
        await conn.execute(
          `INSERT INTO order_status_history (id, order_id, status, note, created_at)
           VALUES (order_status_history_seq.NEXTVAL, :oid, 'CONFIRMED', :note, SYSTIMESTAMP)`,
          { oid: orderId, note: `Payment confirmed via ${source}` },
        );
      }
    });
  }

  async history(me: AuthUser, limit = 50) {
    return this.oracle.query(
      `SELECT p.id, p.payment_number, p.amount_bdt, p.currency, p.status, p.purpose,
              p.order_id, p.provider_ref, p.paid_at, p.created_at, pp.code AS provider_code, pp.name AS provider_name
       FROM payments p JOIN payment_providers pp ON pp.id = p.provider_id
       WHERE p.payer_id = :u ORDER BY p.id DESC FETCH FIRST :lim ROWS ONLY`,
      { u: me.id, lim: Math.min(limit, 100) },
    );
  }

  async getPayment(me: AuthUser, paymentId: number) {
    const rows = await this.oracle.query(
      `SELECT p.*, pp.code AS provider_code, pp.name AS provider_name
       FROM payments p JOIN payment_providers pp ON pp.id = p.provider_id WHERE p.id = :id`,
      { id: paymentId },
    );
    if (!rows[0]) throw new NotFoundException('Payment not found');
    return rows[0];
  }

  private async getOwnedPayment(me: AuthUser, paymentId: number) {
    const p = await this.getPayment(me, paymentId);
    if (Number(p.payer_id) !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new NotFoundException('Payment not found');
    }
    return p;
  }

  async requestRefund(me: AuthUser, paymentId: number, amountBdt: number, reason: string) {
    const p = await this.getOwnedPayment(me, paymentId);
    if (p.status !== 'PAID') throw new BadRequestException('Only paid payments can be refunded');
    if (amountBdt <= 0 || amountBdt > Number(p.amount_bdt)) throw new BadRequestException('Invalid refund amount');
    const existing = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM refunds WHERE payment_id = :pid AND status IN ('PENDING','PROCESSING','COMPLETED')`,
      { pid: paymentId },
    );
    if (existing[0].c > 0) throw new BadRequestException('Refund already requested');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO refunds (id, payment_id, amount_bdt, reason, status, created_at)
         VALUES (refunds_seq.NEXTVAL, :pid, :amt, :reason, 'PENDING', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { pid: paymentId, amt: amountBdt, reason, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async listRefunds(me: AuthUser) {
    return this.oracle.query(
      `SELECT r.*, p.payment_number, p.amount_bdt AS payment_amount
       FROM refunds r JOIN payments p ON p.id = r.payment_id
       WHERE p.payer_id = :u ORDER BY r.id DESC`,
      { u: me.id },
    );
  }
}
