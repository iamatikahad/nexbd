import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { createHash } from 'crypto';
import { Public } from '../../common/decorators';
import { AuthService } from './auth.service';
import {
  DeviceInfoDto,
  LoginDto,
  RefreshDto,
  RegisterEmailDto,
  RegisterPhoneDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/phone')
  registerPhone(@Body() dto: RegisterPhoneDto) {
    return this.auth.registerPhone(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/email')
  registerEmail(@Body() dto: RegisterEmailDto) {
    return this.auth.registerEmail(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify-otp')
  @HttpCode(200)
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyOtp(dto);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    const device = this.extractDevice(req);
    return this.auth.login(dto, device);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  // ---------- Password reset ----------
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body('phone') phone: string) {
    return this.auth.forgotPassword(phone);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() body: { phone: string; otp: string; newPassword: string }) {
    return this.auth.resetPassword(body.phone, body.otp, body.newPassword);
  }

  // ---------- Email OTP password reset ----------
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('forgot-password/email')
  @HttpCode(200)
  forgotPasswordEmail(@Body('email') email: string) {
    return this.auth.forgotPasswordEmail(email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password/email')
  @HttpCode(200)
  resetPasswordEmail(@Body() body: { email: string; otp: string; newPassword: string }) {
    return this.auth.resetPasswordEmail(body.email, body.otp, body.newPassword);
  }

  // ---------- Two-factor auth ----------
  @Post('2fa/setup')
  twoFactorSetup(@CurrentUser() me: AuthUser) {
    return this.auth.twoFactorSetup(me.id);
  }

  @Post('2fa/enable')
  twoFactorEnable(@CurrentUser() me: AuthUser, @Body('otp') otp: string) {
    return this.auth.twoFactorEnable(me.id, otp);
  }

  @Post('2fa/disable')
  twoFactorDisable(@CurrentUser() me: AuthUser, @Body('code') code: string) {
    return this.auth.twoFactorDisable(me.id, code);
  }

  @Get('2fa/status')
  twoFactorStatus(@CurrentUser() me: AuthUser) {
    return this.auth.twoFactorStatus(me.id);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('2fa/login')
  @HttpCode(200)
  twoFactorLogin(@Body() body: { twoFactorToken: string; otp: string }, @Req() req: Request) {
    return this.auth.twoFactorLogin(body.twoFactorToken, body.otp, this.extractDevice(req));
  }

  // ---------- Sessions ----------
  @Get('sessions')
  sessions(@CurrentUser() me: AuthUser) {
    return this.auth.sessions(me.id);
  }

  @Delete('sessions/:id')
  revokeSession(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.auth.revokeSession(me.id, id);
  }

  @Post('sessions/revoke-others')
  revokeOthers(@CurrentUser() me: AuthUser, @Body('refreshToken') refreshToken?: string) {
    const hash = refreshToken
      ? createHash('sha256').update(refreshToken).digest('hex')
      : undefined;
    return this.auth.revokeOtherSessions(me.id, hash);
  }

  // ---------- Deactivation & trusted devices ----------
  @Post('deactivate')
  deactivate(@CurrentUser() me: AuthUser, @Body('password') password: string) {
    return this.auth.deactivate(me.id, password);
  }

  @Post('devices/trust')
  trustDevice(@CurrentUser() me: AuthUser, @Body() body: { deviceId: string; label?: string }) {
    return this.auth.trustDevice(me.id, body.deviceId, body.label);
  }

  @Get('devices/trusted')
  trustedDevices(@CurrentUser() me: AuthUser) {
    return this.auth.trustedDevices(me.id);
  }

  @Delete('devices/trusted/:id')
  revokeTrusted(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.auth.revokeTrustedDevice(me.id, id);
  }

  private extractDevice(req: Request): DeviceInfoDto {
    return {
      deviceName: (req.headers['x-device-name'] as string) ?? undefined,
      deviceId: (req.headers['x-device-id'] as string) ?? undefined,
      platform: (req.headers['x-platform'] as string) ?? undefined,
    };
  }
}
