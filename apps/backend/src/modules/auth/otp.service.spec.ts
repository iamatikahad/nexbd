import { OtpService } from './otp.service';
import { OracleService } from '../../database/oracle.service';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';

const hash = (otp: string) => createHash('sha256').update(otp).digest('hex');
const phone = '01712345678';

function makeOracle(rows: any[] = []) {
  return {
    query: jest.fn().mockResolvedValue(rows),
    execute: jest.fn().mockResolvedValue(1),
  } as unknown as OracleService;
}

function makeConfig(devMode = 'true', maxAttempts = 5, nodeEnv = 'development', sms = false) {
  return {
    get: jest.fn((k: string, d?: unknown) => {
      if (k === 'OTP_DEV_MODE') return devMode;
      if (k === 'OTP_MAX_ATTEMPTS') return maxAttempts;
      if (k === 'OTP_TTL_SECONDS') return 300;
      if (k === 'NODE_ENV') return nodeEnv;
      if (k === 'SMS_GATEWAY_URL') return sms ? 'https://sms.example.com/send' : undefined;
      if (k === 'SMS_GATEWAY_API_KEY') return sms ? 'test-key' : undefined;
      return d;
    }),
  } as unknown as ConfigService;
}

describe('OtpService.verify', () => {
  it('returns false when no OTP record exists', async () => {
    const svc = new OtpService(makeOracle([]), makeConfig());
    await expect(svc.verify(phone, '123456')).resolves.toBe(false);
  });

  it('returns false for expired OTP', async () => {
    const oracle = makeOracle([{ id: 1, otp_hash: hash('123456'), attempts: 0, expires_at: new Date(Date.now() - 1000) }]);
    const svc = new OtpService(oracle, makeConfig());
    await expect(svc.verify(phone, '123456')).resolves.toBe(false);
  });

  it('returns false when max attempts reached', async () => {
    const oracle = makeOracle([{ id: 1, otp_hash: hash('123456'), attempts: 5, expires_at: new Date(Date.now() + 60000) }]);
    const svc = new OtpService(oracle, makeConfig('true', 5));
    await expect(svc.verify(phone, '123456')).resolves.toBe(false);
  });

  it('increments attempts and returns false on wrong OTP', async () => {
    const oracle = makeOracle([{ id: 7, otp_hash: hash('123456'), attempts: 0, expires_at: new Date(Date.now() + 60000) }]);
    const svc = new OtpService(oracle, makeConfig());
    await expect(svc.verify(phone, '999999')).resolves.toBe(false);
    expect(oracle.execute).toHaveBeenCalledWith(
      expect.stringContaining('attempts = attempts + 1'),
      { id: 7 },
    );
    // must NOT mark used
    expect(oracle.execute).not.toHaveBeenCalledWith(
      expect.stringContaining('used_at = SYSDATE, updated_at'),
      expect.anything(),
    );
  });

  it('marks OTP used and returns true on correct OTP', async () => {
    const oracle = makeOracle([{ id: 9, otp_hash: hash('654321'), attempts: 0, expires_at: new Date(Date.now() + 60000) }]);
    const svc = new OtpService(oracle, makeConfig());
    await expect(svc.verify(phone, '654321')).resolves.toBe(true);
    expect(oracle.execute).toHaveBeenCalledWith(
      expect.stringContaining('used_at = SYSDATE'),
      { id: 9 },
    );
  });
});

describe('OtpService.generateAndSend', () => {
  it('returns dev OTP in dev mode and stores hash (not plaintext)', async () => {
    const oracle = makeOracle();
    const svc = new OtpService(oracle, makeConfig('true'));
    const otp = await svc.generateAndSend(phone);
    expect(otp).toMatch(/^\d{6}$/);
    const insertCall = (oracle.execute as jest.Mock).mock.calls.find((c) => String(c[0]).includes('INSERT INTO otp_codes'));
    expect(insertCall).toBeTruthy();
    expect(insertCall![1].otpHash).toBe(hash(otp!));
    expect(insertCall![1].otpHash).not.toBe(otp);
  });

  it('fails closed in non-dev mode when no SMS gateway is configured', async () => {
    const svc = new OtpService(makeOracle(), makeConfig('false'));
    await expect(svc.generateAndSend(phone)).rejects.toThrow(/SMS gateway/);
  });

  it('delivers via SMS gateway and returns null when configured', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
    const svc = new OtpService(makeOracle(), makeConfig('false', 5, 'development', true));
    await expect(svc.generateAndSend(phone)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('https://sms.example.com/send', expect.objectContaining({ method: 'POST' }));
    fetchMock.mockRestore();
  });

  it('refuses to generate OTP when dev mode is enabled in production', async () => {
    const svc = new OtpService(makeOracle(), makeConfig('true', 5, 'production'));
    await expect(svc.generateAndSend(phone)).rejects.toThrow(/OTP_DEV_MODE/);
  });

  it('fails closed in production when no SMS gateway is configured', async () => {
    const svc = new OtpService(makeOracle(), makeConfig('false', 5, 'production', false));
    await expect(svc.generateAndSend(phone)).rejects.toThrow(/SMS gateway/);
  });
});
