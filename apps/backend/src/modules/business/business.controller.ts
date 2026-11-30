import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { BusinessService } from './business.service';

@ApiTags('business')
@ApiBearerAuth()
@Controller()
export class BusinessController {
  constructor(private readonly biz: BusinessService) {}

  @Post('businesses/register')
  register(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.biz.registerBusiness(me, dto);
  }

  @Get('businesses/me')
  my(@CurrentUser() me: AuthUser) {
    return this.biz.myBusiness(me);
  }

  @Get('businesses')
  list(@Query('q') q?: string, @Query('district') district?: string) {
    return this.biz.listBusinesses(q, district);
  }

  @Get('businesses/:id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.biz.getBusiness(id);
  }

  @Post('ads')
  createAd(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.biz.createAd(me, dto);
  }

  @Get('ads/mine')
  myAds(@CurrentUser() me: AuthUser) {
    return this.biz.myAds(me);
  }

  @Get('business/analytics')
  analytics(@CurrentUser() me: AuthUser) {
    return this.biz.analytics(me);
  }

  @Get('business/qr')
  qr(@CurrentUser() me: AuthUser) {
    return this.biz.businessQr(me);
  }

  @Post('business/staff')
  addStaff(@CurrentUser() me: AuthUser, @Body() body: { userId: number; staffRole?: string }) {
    return this.biz.addStaff(me, body);
  }

  @Get('business/staff')
  staff(@CurrentUser() me: AuthUser) {
    return this.biz.listStaff(me);
  }

  @Post('business/staff/:id/remove')
  removeStaff(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.biz.removeStaff(me, id);
  }

  @Get('business/customers')
  customers(@CurrentUser() me: AuthUser) {
    return this.biz.listCustomers(me);
  }
}
