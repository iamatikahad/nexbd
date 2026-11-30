import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Roles } from '../../common/decorators';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN', 'SUPER_ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats(@CurrentUser() me: AuthUser) {
    return this.admin.stats(me);
  }

  @Get('users')
  users(
    @CurrentUser() me: AuthUser,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.admin.listUsers(me, q, status, limit ? parseInt(limit, 10) : 50, offset ? parseInt(offset, 10) : 0);
  }

  @Post('users/:id/status')
  userStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.admin.setUserStatus(me, id, status);
  }

  @Post('users/:id/roles')
  assignRole(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('role') role: string) {
    return this.admin.assignRole(me, id, role);
  }

  @Post('users/:id/roles/remove')
  removeRole(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('role') role: string) {
    return this.admin.removeRole(me, id, role);
  }

  @Get('reports')
  reports(@CurrentUser() me: AuthUser, @Query('status') status?: string) {
    return this.admin.listReports(me, status);
  }

  @Post('reports/:id/resolve')
  resolve(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { status: string; note?: string }) {
    return this.admin.resolveReport(me, id, body.status, body.note);
  }

  @Get('moderation')
  moderation(@CurrentUser() me: AuthUser) {
    return this.admin.moderationQueue(me);
  }

  @Post('moderation/:id/review')
  review(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { action: 'APPROVED' | 'REJECTED'; note?: string }) {
    return this.admin.reviewContent(me, id, body.action, body.note);
  }

  @Get('pending/:entity')
  pending(@CurrentUser() me: AuthUser, @Param('entity') entity: 'sellers' | 'restaurants' | 'businesses' | 'drivers' | 'delivery_partners') {
    return this.admin.listPending(me, entity);
  }

  @Post('entities/:entity/:id/status')
  entityStatus(
    @CurrentUser() me: AuthUser,
    @Param('entity') entity: 'sellers' | 'restaurants' | 'businesses' | 'drivers' | 'delivery_partners',
    @Param('id', ParseIntPipe) id: number,
    @Body('status') status: string,
  ) {
    return this.admin.setEntityStatus(me, entity, id, status);
  }

  @Get('miniapps/pending')
  pendingMiniApps(@CurrentUser() me: AuthUser) {
    return this.admin.listPendingMiniApps(me);
  }

  @Get('ads/pending')
  pendingAds(@CurrentUser() me: AuthUser) {
    return this.admin.listPendingAds(me);
  }

  @Post('miniapps/:id/review')
  miniAppReview(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { action: 'PUBLISHED' | 'REJECTED'; note?: string }) {
    return this.admin.reviewMiniApp(me, id, body.action, body.note);
  }

  @Post('ads/:id/review')
  adReview(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { action: 'ACTIVE' | 'REJECTED' }) {
    return this.admin.reviewAd(me, id, body.action);
  }

  @Get('audit-logs')
  audit(@CurrentUser() me: AuthUser, @Query('entityType') entityType?: string, @Query('entityId') entityId?: string, @Query('limit') limit?: string) {
    return this.admin.auditLogs(me, entityType, entityId ? parseInt(entityId, 10) : undefined, limit ? parseInt(limit, 10) : 100);
  }

  // ---------- system config ----------
  @Get('config')
  config(@CurrentUser() me: AuthUser) {
    return this.admin.getConfig(me);
  }

  @Post('config')
  setConfig(@CurrentUser() me: AuthUser, @Body() body: { key: string; value: string; description?: string }) {
    return this.admin.setConfig(me, body.key, body.value, body.description);
  }

  // ---------- fraud & analytics ----------
  @Get('fraud')
  fraud(@CurrentUser() me: AuthUser) {
    return this.admin.fraudOverview(me);
  }

  @Get('analytics/platform')
  platformAnalytics(@CurrentUser() me: AuthUser) {
    return this.admin.platformAnalytics(me);
  }
}
