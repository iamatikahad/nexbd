import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('unread') unread?: string, @Query('limit') limit?: string) {
    return this.notifications.list(me, { unreadOnly: unread === 'true', limit: limit ? parseInt(limit, 10) : 50 });
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() me: AuthUser) {
    return this.notifications.unreadCount(me);
  }

  @Post('read-all')
  readAll(@CurrentUser() me: AuthUser) {
    return this.notifications.markAllRead(me);
  }

  @Post(':id/read')
  read(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.notifications.markRead(me, id);
  }

  @Get('preferences')
  getPrefs(@CurrentUser() me: AuthUser) {
    return this.notifications.getPreferences(me);
  }

  @Put('preferences')
  updatePrefs(@CurrentUser() me: AuthUser, @Body() body: Record<string, unknown>) {
    return this.notifications.updatePreferences(me, body);
  }
}
