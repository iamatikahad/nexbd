import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { RewardsService } from './rewards.service';

@ApiTags('rewards')
@ApiBearerAuth()
@Controller('rewards')
export class RewardsController {
  constructor(private readonly rw: RewardsService) {}

  @Get('dashboard') dashboard(@CurrentUser() me: AuthUser) { return this.rw.dashboard(me); }
  @Get('history') history(@CurrentUser() me: AuthUser, @Query('page') page?: string) { return this.rw.history(me, page ? +page : 1); }
  @Post('redeem') redeem(@CurrentUser() me: AuthUser, @Body() dto: { points: number; note?: string }) {
    return this.rw.redeem(me, Number(dto.points), dto.note);
  }
  @Get('campaigns') campaigns(@CurrentUser() me: AuthUser) { return this.rw.listCampaigns(me); }
  @Post('campaigns') createCampaign(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.rw.upsertCampaign(me, null, dto); }
  @Put('campaigns/:id') updateCampaign(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.rw.upsertCampaign(me, id, dto);
  }
}
