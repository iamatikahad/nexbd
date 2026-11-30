import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { createHmac } from 'crypto';
import { AppModule } from '../app.module';

/**
 * API + WebSocket integration tests against the real Oracle database.
 * Creates throwaway users with unique phone numbers; does not touch seed data.
 */
jest.setTimeout(120000);

const PORT = 4399;
const API = `http://localhost:${PORT}/api`;
const ORIGIN = `http://localhost:${PORT}`;
const uniq = Date.now().toString().slice(-8);
const phoneA = `019${uniq}`;
const phoneB = `018${uniq}`;
const phoneC = `017${uniq}`;

let app: INestApplication;
let tokenA = '';
let tokenB = '';
let tokenC = '';
let userA = 0;
let userB = 0;
let convId = 0;
let mediaIdA = 0;

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function registerUser(phone: string, name: string): Promise<string> {
  const reg = await request(API)
    .post('/auth/register/phone')
    .send({ phone, password: 'itest12345', displayName: name });
  expect(reg.status).toBeLessThan(300);
  const otp = reg.body.data.devOtp;
  expect(otp).toBeTruthy();
  const ver = await request(API)
    .post('/auth/verify-otp')
    .send({ phone, otp });
  expect(ver.status).toBeLessThan(300);
  return ver.body.data.accessToken as string;
}

function connectSocket(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = io(`http://localhost:${PORT}/realtime`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 8000,
    });
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 9000);
    s.on('connect', () => {
      // Server may accept the transport then disconnect on bad auth —
      // only resolve if the socket is still connected shortly after.
      setTimeout(() => {
        clearTimeout(timer);
        if (s.connected) resolve(s);
        else reject(new Error('disconnected after connect (auth rejected)'));
      }, 400);
    });
    s.on('connect_error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function waitEvent<T = unknown>(s: Socket, event: string, ms = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (payload: T) => { clearTimeout(t); resolve(payload); });
  });
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(PORT);

  tokenA = await registerUser(phoneA, 'ITest Alpha');
  tokenB = await registerUser(phoneB, 'ITest Beta');
  tokenC = await registerUser(phoneC, 'ITest Gamma');
  userA = (await request(API).get('/users/me').set('Authorization', `Bearer ${tokenA}`)).body.data.id;
  userB = (await request(API).get('/users/me').set('Authorization', `Bearer ${tokenB}`)).body.data.id;

  // user A uploads a private media file for ACL/signature tests
  const up = await request(API).post('/media/upload')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', TINY_PNG, { filename: 't.png', contentType: 'image/png' })
    .field('purpose', 'GENERAL');
  expect(up.status).toBeLessThan(300);
  mediaIdA = up.body.data.id;
  expect(mediaIdA).toBeGreaterThan(0);
});

afterAll(async () => {
  await app.close();
});

describe('API integration (real Oracle)', () => {
  it('health endpoint returns ok with database', async () => {
    const r = await request(API).get('/health');
    expect(r.status).toBe(200);
    expect(r.body.data.database.ok).toBe(true);
  });

  it('rejects invalid phone format on register', async () => {
    const r = await request(API).post('/auth/register/phone')
      .send({ phone: '12345', password: 'itest12345' });
    expect(r.status).toBe(400);
  });

  it('rejects short password on register', async () => {
    const r = await request(API).post('/auth/register/phone')
      .send({ phone: `016${uniq}`, password: 'short', displayName: 'X' }); // valid format, short pw
    expect(r.status).toBe(400);
  });

  it('rejects wrong password on login', async () => {
    const r = await request(API).post('/auth/login')
      .send({ identifier: phoneA, password: 'wrong-password' });
    expect(r.status).toBe(401);
  });

  it('OTP: wrong code rejected and max attempts lock out the correct code', async () => {
    const phone = `017${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    const reg = await request(API).post('/auth/register/phone')
      .send({ phone, password: 'itest12345', displayName: 'OtpNeg' });
    expect(reg.status).toBeLessThan(300);
    const otp = reg.body.data.devOtp as string;
    expect(otp).toMatch(/^\d{6}$/);
    const wrong = otp === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) {
      const r = await request(API).post('/auth/verify-otp').send({ phone, otp: wrong });
      expect(r.status).toBe(400);
    }
    // attempts exhausted — even the correct OTP must now fail
    const r2 = await request(API).post('/auth/verify-otp').send({ phone, otp });
    expect(r2.status).toBe(400);
  });

  it('GET /users/me requires auth and returns the right user', async () => {
    expect((await request(API).get('/users/me')).status).toBe(401);
    const r = await request(API).get('/users/me').set('Authorization', `Bearer ${tokenA}`);
    expect(r.status).toBe(200);
    expect(r.body.data.id).toBe(userA);
  });

  it('rejects malformed bearer tokens', async () => {
    const r = await request(API).get('/users/me').set('Authorization', 'Bearer not-a-jwt');
    expect(r.status).toBe(401);
  });

  it('media: signed URLs — issue, use anonymously, reject tamper/expiry', async () => {
    // owner can mint a signed URL
    const sign = await request(API).get(`/media/${mediaIdA}/sign`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(sign.status).toBe(200);
    const rel = sign.body.data.url as string;
    expect(rel).toContain('exp=');
    expect(rel).toContain('sig=');

    // non-owner cannot mint one
    const denied = await request(API).get(`/media/${mediaIdA}/sign`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(denied.status).toBe(404);

    // anonymous fetch with valid signature works (no JWT needed)
    const ok = await request(ORIGIN).get(rel);
    expect(ok.status).toBeLessThan(300);
    expect(ok.headers['content-type']).toContain('image/png');

    // tampered signature rejected
    const badSig = rel.replace(/sig=./, (m) => `sig=${m.endsWith('0') ? '1' : '0'}`);
    expect((await request(ORIGIN).get(badSig)).status).toBe(401);

    // signature minted for a different media id rejected
    const otherId = mediaIdA === 6 ? 7 : 6;
    const cross = rel.replace(`/media/${mediaIdA}/`, `/media/${otherId}/`);
    expect([401, 404]).toContain((await request(ORIGIN).get(cross)).status);

    // expired signature rejected — forge with the env secret (test-only)
    const secret = process.env.MEDIA_URL_SECRET || process.env.JWT_ACCESS_SECRET || '';
    const pastExp = Math.floor(Date.now() / 1000) - 60;
    const pastSig = createHmac('sha256', secret).update(`media:${mediaIdA}:${pastExp}`).digest('hex');
    const expired = await request(ORIGIN)
      .get(`/api/media/${mediaIdA}/content?exp=${pastExp}&sig=${pastSig}`);
    expect(expired.status).toBe(401);
  });

  it('media content requires auth; non-owner gets 404', async () => {
    // media id 6 was uploaded by the seed E2E user — not owned by test users
    expect((await request(API).get('/media/6/content')).status).toBe(401);
    const r = await request(API).get('/media/6/content').set('Authorization', `Bearer ${tokenB}`);
    expect(r.status).toBe(404);
    const bad = await request(API).get('/media/999999/content').set('Authorization', `Bearer ${tokenA}`);
    expect(bad.status).toBe(404);
  });

  it('chat: non-member cannot read another conversation', async () => {
    // create A<->B conversation
    const conv = await request(API).post('/chat/conversations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ type: 'DIRECT', userId: userB });
    expect(conv.status).toBeLessThan(300);
    convId = conv.body.data.id ?? conv.body.data.conversation_id;
    expect(convId).toBeTruthy();

    // Non-friend DMs start as message requests — B must accept before replying.
    const accept = await request(API).post(`/chat/conversations/${convId}/request/accept`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(accept.status).toBeLessThan(300);

    const denied = await request(API)
      .get(`/chat/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${tokenC}`);
    expect([403, 404]).toContain(denied.status);
  });

  it('payment callback rejects bad signature and accepts valid HMAC shape', async () => {
    const payload = JSON.stringify({ paymentNumber: 'PAY-ITEST-NONE', status: 'SUCCESS' });
    const bad = await request(API).post('/payments/callback/BKASH')
      .send({ payload, signature: 'deadbeef' });
    expect(bad.status).toBe(400);

    const secret = process.env.PAYMENT_CALLBACK_SECRET || '';
    const sig = createHmac('sha256', secret).update(payload).digest('hex');
    const good = await request(API).post('/payments/callback/BKASH')
      .send({ payload, signature: sig });
    // signature valid → reaches payment lookup → 404 for unknown payment
    expect(good.status).toBe(404);
  });

  it('payment callback: success, replay dedup, FAILED guard, field mismatches', async () => {
    const secret = process.env.PAYMENT_CALLBACK_SECRET || '';
    const sign = (p: string) => createHmac('sha256', secret).update(p).digest('hex');
    const cb = (payload: string) =>
      request(API).post('/payments/callback/BKASH').send({ payload, signature: sign(payload) });

    // initiate a real payment
    const init = await request(API).post('/payments/initiate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ providerCode: 'BKASH', amountBdt: 777, purpose: 'ITEST' });
    expect(init.status).toBeLessThan(300);
    const pay = init.body.data.payment;
    expect(pay.status).toBe('INITIATED');

    // SUCCESS callback marks it PAID
    const okPayload = JSON.stringify({
      paymentId: pay.id, paymentNumber: pay.paymentNumber,
      status: 'SUCCESS', amountBdt: 777, currency: 'BDT', providerRef: pay.providerRef,
    });
    const ok = await cb(okPayload);
    expect(ok.status).toBeLessThan(300);
    const after = await request(API).get(`/payments/${pay.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(after.body.data.status).toBe('PAID');

    // identical replay is deduplicated
    const dup = await cb(okPayload);
    expect(dup.status).toBeLessThan(300);
    expect(dup.body.data.duplicate).toBe(true);

    // a FAILED callback must not flip a PAID payment
    const failPayload = JSON.stringify({ paymentId: pay.id, status: 'FAILED' });
    const fail = await cb(failPayload);
    expect(fail.status).toBeLessThan(300);
    const stillPaid = await request(API).get(`/payments/${pay.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(stillPaid.body.data.status).toBe('PAID');

    // valid signature but wrong amount → rejected
    const init2 = await request(API).post('/payments/initiate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ providerCode: 'BKASH', amountBdt: 500, purpose: 'ITEST' });
    const pay2 = init2.body.data.payment;
    const badAmt = JSON.stringify({ paymentId: pay2.id, status: 'SUCCESS', amountBdt: 1 });
    expect((await cb(badAmt)).status).toBe(400);

    // valid signature but wrong provider reference → rejected
    const badRef = JSON.stringify({ paymentId: pay2.id, status: 'SUCCESS', providerRef: 'WRONG-REF' });
    expect((await cb(badRef)).status).toBe(400);

    // pay2 must remain INITIATED after rejected callbacks
    const p2 = await request(API).get(`/payments/${pay2.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(p2.body.data.status).toBe('INITIATED');
  });

  it('admin endpoints deny non-admin users', async () => {
    const r = await request(API).get('/admin/stats').set('Authorization', `Bearer ${tokenA}`);
    expect([401, 403]).toContain(r.status);
  });
});

describe('WebSocket realtime (real server)', () => {
  let sockA: Socket;
  let sockB: Socket;
  let sockC: Socket;

  beforeAll(async () => {
    sockA = await connectSocket(tokenA);
    sockB = await connectSocket(tokenB);
    sockC = await connectSocket(tokenC);
    sockA.emit('conversation:join', { conversationId: convId });
    sockB.emit('conversation:join', { conversationId: convId });
    // C is NOT a member — join must be refused server-side
    sockC.emit('conversation:join', { conversationId: convId });
    await new Promise((r) => setTimeout(r, 400));
  });

  afterAll(() => { sockA?.disconnect(); sockB?.disconnect(); sockC?.disconnect(); });

  it('delivers message:new to conversation members', async () => {
    const got = waitEvent(sockA, 'message:new');
    const send = await request(API).post(`/chat/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ msgType: 'TEXT', content: 'ws-integration-test' });
    expect(send.status).toBeLessThan(300);
    const msg = await got;
    expect((msg as { content: string }).content).toBe('ws-integration-test');
  });

  it('emits message:read with userId and upToMessageId', async () => {
    const got = waitEvent(sockB, 'message:read');
    const r = await request(API).post(`/chat/conversations/${convId}/read`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    expect(r.status).toBeLessThan(300);
    const payload = await got as { userId: number; upToMessageId: number };
    expect(payload.userId).toBe(userA);
    expect(payload.upToMessageId).toBeGreaterThan(0);
  });

  it('relays typing events within the conversation only', async () => {
    const got = waitEvent(sockA, 'typing');
    sockB.emit('typing', { conversationId: convId, isTyping: true });
    const payload = await got as { userId: number; isTyping: boolean };
    expect(payload.userId).toBe(userB);
    expect(payload.isTyping).toBe(true);
  });

  it('does not leak message:new to non-member sockets', async () => {
    let leaked = false;
    sockC.on('message:new', () => { leaked = true; });
    await request(API).post(`/chat/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ msgType: 'TEXT', content: 'secret-for-members-only' });
    await new Promise((r) => setTimeout(r, 1200));
    expect(leaked).toBe(false);
  });

  it('ping/pong works', async () => {
    const got = waitEvent<{ t: number }>(sockA, 'pong');
    sockA.emit('ping');
    const p = await got;
    expect(p.t).toBeGreaterThan(0);
  });

  it('rejects connections with invalid tokens', async () => {
    await expect(connectSocket('bad-token')).rejects.toThrow();
  });
});
