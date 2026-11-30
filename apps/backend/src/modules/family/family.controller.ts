import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { FamilyService } from './family.service';

@ApiTags('family')
@ApiBearerAuth()
@Controller('family')
export class FamilyController {
  constructor(private readonly fam: FamilyService) {}

  @Get('mine') mine(@CurrentUser() me: AuthUser) { return this.fam.myFamilies(me); }
  @Post() create(@CurrentUser() me: AuthUser, @Body('name') name: string) { return this.fam.createFamily(me, name); }
  @Get(':id') get(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.fam.getFamily(me, id); }
  @Post(':id/invite') invite(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('userId') userId: number) {
    return this.fam.invite(me, id, Number(userId));
  }
  @Post(':id/respond') respond(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('accept') accept: boolean | string) {
    return this.fam.respondInvite(me, id, accept === true || accept === 'true');
  }
  @Put(':id/members/:memberId/role') setRole(@CurrentUser() me: AuthUser,
      @Param('id', ParseIntPipe) id: number, @Param('memberId', ParseIntPipe) mid: number, @Body('role') role: string) {
    return this.fam.setRole(me, id, mid, role);
  }
  @Post(':id/members/:memberId/remove') removeMember(@CurrentUser() me: AuthUser,
      @Param('id', ParseIntPipe) id: number, @Param('memberId', ParseIntPipe) mid: number) {
    return this.fam.removeMember(me, id, mid);
  }
  @Post(':id/leave') leave(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.fam.leave(me, id); }

  @Get(':id/events') events(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.fam.listEvents(me, id); }
  @Post(':id/events') addEvent(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) { return this.fam.addEvent(me, id, dto); }
  @Delete('events/:eventId') deleteEvent(@CurrentUser() me: AuthUser, @Param('eventId', ParseIntPipe) eid: number) { return this.fam.deleteEvent(me, eid); }

  @Get(':id/items') items(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.fam.listItems(me, id); }
  @Post(':id/items') addItem(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('title') title: string) { return this.fam.addItem(me, id, title); }
  @Post('items/:itemId/toggle') toggleItem(@CurrentUser() me: AuthUser, @Param('itemId', ParseIntPipe) iid: number) { return this.fam.toggleItem(me, iid); }
  @Delete('items/:itemId') deleteItem(@CurrentUser() me: AuthUser, @Param('itemId', ParseIntPipe) iid: number) { return this.fam.deleteItem(me, iid); }
}
