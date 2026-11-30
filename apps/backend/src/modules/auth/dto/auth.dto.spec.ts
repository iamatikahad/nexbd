import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  BD_PHONE_REGEX,
  LoginDto,
  RegisterEmailDto,
  RegisterPhoneDto,
  VerifyOtpDto,
} from './auth.dto';

describe('BD_PHONE_REGEX', () => {
  it.each(['01712345678', '8801712345678', '+8801712345678', '01345678901', '01987654321'])(
    'accepts valid BD number %s',
    (phone) => expect(BD_PHONE_REGEX.test(phone)).toBe(true),
  );
  it.each(['', '12345', '0171234567', '017123456789', '01212345678', '01112345678', '911712345678', '0171234567a', '+15551234567'])(
    'rejects invalid number %s',
    (phone) => expect(BD_PHONE_REGEX.test(phone)).toBe(false),
  );
});

describe('RegisterPhoneDto validation', () => {
  it('accepts valid registration', async () => {
    const dto = plainToInstance(RegisterPhoneDto, { phone: '01712345678', password: 'password123', displayName: 'Atik' });
    expect(await validate(dto)).toHaveLength(0);
  });
  it('rejects bad phone', async () => {
    const dto = plainToInstance(RegisterPhoneDto, { phone: '123', password: 'password123' });
    const errs = await validate(dto);
    expect(errs.some((e) => e.property === 'phone')).toBe(true);
  });
  it('rejects short password', async () => {
    const dto = plainToInstance(RegisterPhoneDto, { phone: '01712345678', password: 'short' });
    const errs = await validate(dto);
    expect(errs.some((e) => e.property === 'password')).toBe(true);
  });
  it('allows missing password (OTP-only registration)', async () => {
    const dto = plainToInstance(RegisterPhoneDto, { phone: '01712345678' });
    expect(await validate(dto)).toHaveLength(0);
  });
});

describe('RegisterEmailDto validation', () => {
  it('rejects invalid email', async () => {
    const dto = plainToInstance(RegisterEmailDto, { email: 'not-an-email', password: 'password123' });
    const errs = await validate(dto);
    expect(errs.some((e) => e.property === 'email')).toBe(true);
  });
  it('rejects short password', async () => {
    const dto = plainToInstance(RegisterEmailDto, { email: 'a@b.com', password: '1234567' });
    const errs = await validate(dto);
    expect(errs.some((e) => e.property === 'password')).toBe(true);
  });
});

describe('VerifyOtpDto validation', () => {
  it('requires exactly 6 chars', async () => {
    const bad = plainToInstance(VerifyOtpDto, { phone: '01712345678', otp: '12345' });
    const good = plainToInstance(VerifyOtpDto, { phone: '01712345678', otp: '123456' });
    expect((await validate(bad)).length).toBeGreaterThan(0);
    expect(await validate(good)).toHaveLength(0);
  });
});

describe('LoginDto validation', () => {
  it('accepts phone/email/username identifier', async () => {
    const dto = plainToInstance(LoginDto, { identifier: '01712345678', password: 'x' });
    expect(await validate(dto)).toHaveLength(0);
  });
});
