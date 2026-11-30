import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { MiniAppsService } from './miniapps.service';

@ApiTags('miniapps')
@ApiBearerAuth()
@Controller()
export class MiniAppsController {
  constructor(private readonly apps: MiniAppsService) {}

  @Get('miniapps')
  directory(@Query('q') q?: string, @Query('category') category?: string) {
    return this.apps.directory(q, category);
  }

  // Static routes MUST precede 'miniapps/:id' or they get shadowed.
  @Get('miniapps/mine')
  mine(@CurrentUser() me: AuthUser) {
    return this.apps.myApps(me);
  }

  @Get('miniapps/installed')
  installed(@CurrentUser() me: AuthUser) {
    return this.apps.myInstalls(me);
  }

  @Get('miniapps/favorites/mine')
  myFavorites(@CurrentUser() me: AuthUser) {
    return this.apps.favorites(me);
  }

  @Get('miniapps/:id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.apps.getMiniApp(id);
  }

  @Post('miniapps')
  create(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.apps.createApp(me, dto);
  }

  @Post('miniapps/:id/submit')
  submit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.apps.submitForReview(me, id);
  }

  @Post('miniapps/:id/install')
  install(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.apps.install(me, id);
  }

  @Post('miniapps/:id/events')
  track(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { eventType: string; metadata?: unknown }) {
    return this.apps.trackEvent(me, id, body.eventType, body.metadata);
  }

  @Get('miniapps/:id/analytics')
  analytics(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.apps.appAnalytics(me, id);
  }

  @Post('miniapps/:id/reviews')
  addReview(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
            @Body() body: { rating: number; review?: string }) {
    return this.apps.addReview(me, id, body);
  }

  @Get('miniapps/:id/reviews')
  reviews(@Param('id', ParseIntPipe) id: number) {
    return this.apps.reviews(id);
  }

  @Post('miniapps/:id/favorite')
  favorite(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.apps.toggleFavorite(me, id);
  }
}
