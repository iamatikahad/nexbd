import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { DevplatformService } from './devplatform.service';

@ApiTags('developer')
@ApiBearerAuth()
@Controller('dev')
export class DevplatformController {
  constructor(private readonly dev: DevplatformService) {}

  @Get('apps') apps(@CurrentUser() me: AuthUser) { return this.dev.myApps(me); }
  @Post('apps') createApp(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.dev.createApp(me, dto); }

  @Get('apps/:appId/keys') keys(@CurrentUser() me: AuthUser, @Param('appId', ParseIntPipe) appId: number) { return this.dev.listKeys(me, appId); }
  @Post('apps/:appId/keys') createKey(@CurrentUser() me: AuthUser, @Param('appId', ParseIntPipe) appId: number, @Body() dto: any) {
    return this.dev.createKey(me, appId, dto);
  }
  @Delete('apps/:appId/keys/:keyId') revokeKey(@CurrentUser() me: AuthUser,
      @Param('appId', ParseIntPipe) appId: number, @Param('keyId', ParseIntPipe) keyId: number) {
    return this.dev.revokeKey(me, appId, keyId);
  }

  @Get('apps/:appId/webhooks') webhooks(@CurrentUser() me: AuthUser, @Param('appId', ParseIntPipe) appId: number) { return this.dev.listWebhooks(me, appId); }
  @Post('apps/:appId/webhooks') createWebhook(@CurrentUser() me: AuthUser, @Param('appId', ParseIntPipe) appId: number, @Body() dto: any) {
    return this.dev.createWebhook(me, appId, dto);
  }
  @Delete('apps/:appId/webhooks/:wid') deleteWebhook(@CurrentUser() me: AuthUser,
      @Param('appId', ParseIntPipe) appId: number, @Param('wid', ParseIntPipe) wid: number) {
    return this.dev.deleteWebhook(me, appId, wid);
  }

  @Get('apps/:appId/usage') usage(@CurrentUser() me: AuthUser, @Param('appId', ParseIntPipe) appId: number) { return this.dev.usage(me, appId); }
}
