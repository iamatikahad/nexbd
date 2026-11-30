import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { FriendsService } from './friends.service';
import {
  BlockUserDto,
  CreateContactGroupDto,
  RespondFriendRequestDto,
  SendFriendRequestDto,
  SyncContactsDto,
} from './dto/friend.dto';

@ApiTags('friends')
@ApiBearerAuth()
@Controller('friends')
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser) {
    return this.friends.listFriends(me);
  }

  @Post('requests')
  sendRequest(@CurrentUser() me: AuthUser, @Body() dto: SendFriendRequestDto) {
    return this.friends.sendRequest(me, dto);
  }

  @Get('requests/pending')
  pending(@CurrentUser() me: AuthUser) {
    return this.friends.pendingRequests(me);
  }

  @Get('requests/sent')
  sent(@CurrentUser() me: AuthUser) {
    return this.friends.sentRequests(me);
  }

  @Post('requests/:id/respond')
  respond(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespondFriendRequestDto,
  ) {
    return this.friends.respond(me, id, dto.action);
  }

  @Delete('requests/:id')
  cancel(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.friends.cancelRequest(me, id);
  }

  @Delete(':userId')
  remove(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.removeFriend(me, userId);
  }

  @Post('block')
  block(@CurrentUser() me: AuthUser, @Body() dto: BlockUserDto) {
    return this.friends.block(me, dto);
  }

  @Delete('block/:userId')
  unblock(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.unblock(me, userId);
  }

  @Get('blocked')
  blocked(@CurrentUser() me: AuthUser) {
    return this.friends.listBlocked(me);
  }

  @Post('restrict/:userId')
  restrict(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.restrict(me, userId);
  }

  @Delete('restrict/:userId')
  unrestrict(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.unrestrict(me, userId);
  }

  @Get('restricted')
  restricted(@CurrentUser() me: AuthUser) {
    return this.friends.listRestricted(me);
  }

  @Get('restrict/:userId')
  isRestricted(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.isRestricted(me, userId);
  }

  @Post('contacts/sync')
  syncContacts(@CurrentUser() me: AuthUser, @Body() dto: SyncContactsDto) {
    return this.friends.syncContacts(me, dto);
  }

  @Get('groups')
  groups(@CurrentUser() me: AuthUser) {
    return this.friends.listContactGroups(me);
  }

  @Post('groups')
  createGroup(@CurrentUser() me: AuthUser, @Body() dto: CreateContactGroupDto) {
    return this.friends.createContactGroup(me, dto);
  }

  @Post('report/:userId')
  report(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() body: { reason: string; details?: string },
  ) {
    return this.friends.reportUser(me, userId, body.reason, body.details);
  }

  // ---------- friend lists & snooze ----------
  @Put('list/:userId')
  setFriendList(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number,
    @Body() body: { list?: string }) {
    return this.friends.setFriendList(me, userId, body.list ?? 'FRIEND');
  }

  @Post('snooze/:userId')
  snooze(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number,
    @Body() body: { days?: number }) {
    return this.friends.snooze(me, userId, body.days ?? 30);
  }

  @Delete('snooze/:userId')
  unsnooze(@CurrentUser() me: AuthUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.friends.unsnooze(me, userId);
  }

  @Get('snoozed')
  snoozed(@CurrentUser() me: AuthUser) {
    return this.friends.listSnoozed(me);
  }
}
