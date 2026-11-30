import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { CommunityService } from './community.service';

@ApiTags('community')
@ApiBearerAuth()
@Controller('community')
export class CommunityController {
  constructor(private readonly comm: CommunityService) {}

  @Public() @Get()
  list(@Query('type') type?: string, @Query('districtId') did?: string,
       @Query('upazilaId') uid?: string, @Query('mine') mine?: string,
       @CurrentUser() me?: AuthUser) {
    return this.comm.listCommunities({
      type, districtId: did ? +did : undefined, upazilaId: uid ? +uid : undefined,
      mine: mine === '1',
    }, me);
  }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: AuthUser) { return this.comm.getCommunity(id, me); }
  @Post() create(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.comm.createCommunity(me, dto); }
  @Post(':id/join') join(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.comm.join(me, id); }
  @Post(':id/leave') leave(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.comm.leave(me, id); }
  @Put(':id/members/:userId/role') setRole(@CurrentUser() me: AuthUser,
      @Param('id', ParseIntPipe) id: number, @Param('userId', ParseIntPipe) uid: number, @Body('role') role: string) {
    return this.comm.setMemberRole(me, id, uid, role);
  }
  @Post(':id/members/:userId/ban') ban(@CurrentUser() me: AuthUser,
      @Param('id', ParseIntPipe) id: number, @Param('userId', ParseIntPipe) uid: number) {
    return this.comm.banMember(me, id, uid);
  }
  @Get(':id/members') members(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.comm.members(me, id); }

  @Get(':id/announcements') announcements(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.comm.listAnnouncements(me, id); }
  @Post(':id/announcements') addAnnouncement(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.comm.addAnnouncement(me, id, dto);
  }
  @Put('announcements/:aid/pin') pin(@CurrentUser() me: AuthUser, @Param('aid', ParseIntPipe) aid: number, @Body('pinned') pinned: boolean | string) {
    return this.comm.pinAnnouncement(me, aid, pinned === true || pinned === 'true');
  }

  @Get(':id/listings') listings(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Query('type') type?: string) {
    return this.comm.listListings(me, id, type);
  }
  @Post(':id/listings') addListing(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.comm.addListing(me, id, dto);
  }
  @Post('listings/:lid/close') closeListing(@CurrentUser() me: AuthUser, @Param('lid', ParseIntPipe) lid: number) { return this.comm.closeListing(me, lid); }
}
