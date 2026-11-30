import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatAdvancedService } from './chat-advanced.service';
import {
  AddMembersDto,
  BusinessChatSettingsDto,
  CreateConversationDto,
  EditMessageDto,
  FolderDto,
  ScheduleMessageDto,
  SendMessageDto,
  SetRoleDto,
  UpdateConversationDto,
  UpdateMemberPrefsDto,
  VoteDto,
} from './dto/chat.dto';

@ApiTags('chat')
@ApiBearerAuth()
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly adv: ChatAdvancedService,
  ) {}

  // ---------- conversations ----------
  @Get('conversations')
  conversations(@CurrentUser() me: AuthUser) {
    return this.chat.listConversations(me);
  }

  @Post('conversations')
  createConversation(@CurrentUser() me: AuthUser, @Body() dto: CreateConversationDto) {
    return this.chat.createConversation(me, dto);
  }

  @Get('conversations/:id')
  conversation(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.getConversation(me, id);
  }

  @Get('conversations/:id/members')
  members(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.listMembers(me, id);
  }

  @Post('conversations/:id/members')
  addMembers(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddMembersDto,
  ) {
    return this.chat.addMembers(me, id, dto);
  }

  @Delete('conversations/:id/members/:userId')
  removeMember(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.chat.removeMember(me, id, userId);
  }

  @Put('conversations/:id')
  updateConversation(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateConversationDto,
  ) {
    return this.chat.updateConversation(me, id, dto);
  }

  // ---------- messages ----------
  @Get('conversations/:id/messages')
  messages(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string,
  ) {
    if (q) return this.chat.searchMessages(me, id, q);
    return this.chat.listMessages(me, id, before ? parseInt(before, 10) : undefined, limit ? parseInt(limit, 10) : 50);
  }

  @Post('conversations/:id/messages')
  sendMessage(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.chat.sendMessage(me, id, dto);
  }

  @Post('conversations/:id/read')
  markRead(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('upToMessageId') upToMessageId?: number,
  ) {
    return this.chat.markRead(me, id, upToMessageId);
  }

  @Get('conversations/:id/pinned')
  pinned(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.listPinned(me, id);
  }

  @Put('messages/:id')
  editMessage(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EditMessageDto,
  ) {
    return this.chat.editMessage(me, id, dto);
  }

  @Delete('messages/:id')
  deleteForMe(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.deleteForMe(me, id);
  }

  @Post('messages/:id/recall')
  recall(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.recallMessage(me, id);
  }

  @Post('messages/:id/forward/:conversationId')
  forward(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('conversationId', ParseIntPipe) conversationId: number,
  ) {
    return this.chat.forwardMessage(me, id, conversationId);
  }

  @Get('conversations/:id/reactions')
  convReactions(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.listConversationReactions(id, me.id);
  }

  @Post('messages/:id/reactions')
  react(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('emoji') emoji: string,
  ) {
    return this.chat.react(me, id, emoji);
  }

  @Delete('messages/:id/reactions')
  unreact(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('emoji') emoji: string,
  ) {
    return this.chat.unreact(me, id, emoji);
  }

  @Post('messages/:id/pin')
  pin(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.togglePin(me, id);
  }

  @Post('messages/:id/favorite')
  favorite(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.chat.toggleFavorite(me, id);
  }

  @Get('favorites')
  favorites(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.chat.listFavorites(me, limit ? parseInt(limit, 10) : 50);
  }

  // ---------- member prefs (pin/archive/mute/wallpaper/notify) ----------
  @Get('conversations-advanced')
  conversationsAdvanced(@CurrentUser() me: AuthUser) {
    return this.adv.listConversationsAdvanced(me);
  }

  @Put('conversations/:id/members/me/prefs')
  memberPrefs(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMemberPrefsDto,
  ) {
    return this.adv.updateMemberPrefs(me, id, dto);
  }

  // ---------- folders ----------
  @Get('folders')
  folders(@CurrentUser() me: AuthUser) {
    return this.adv.listFolders(me);
  }

  @Post('folders')
  createFolder(@CurrentUser() me: AuthUser, @Body() dto: FolderDto) {
    return this.adv.createFolder(me, dto);
  }

  @Delete('folders/:id')
  deleteFolder(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.deleteFolder(me, id);
  }

  @Put('folders/:id/conversations')
  folderConversations(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('conversationIds') conversationIds: number[],
  ) {
    if (!Array.isArray(conversationIds)) throw new BadRequestException('conversationIds must be an array');
    return this.adv.setFolderConversations(me, id, conversationIds);
  }

  // ---------- drafts ----------
  @Get('conversations/:id/draft')
  getDraft(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.getDraft(me, id);
  }

  @Put('conversations/:id/draft')
  saveDraft(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.adv.saveDraft(me, id, dto);
  }

  @Delete('conversations/:id/draft')
  clearDraft(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.clearDraft(me, id);
  }

  // ---------- scheduled messages ----------
  @Post('conversations/:id/schedule')
  schedule(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ScheduleMessageDto,
  ) {
    return this.adv.scheduleMessage(me, id, dto);
  }

  @Get('scheduled')
  scheduled(@CurrentUser() me: AuthUser, @Query('conversationId') convId?: string) {
    return this.adv.listScheduled(me, convId ? parseInt(convId, 10) : undefined);
  }

  @Delete('scheduled/:id')
  cancelScheduled(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.cancelScheduled(me, id);
  }

  // ---------- polls / quizzes ----------
  @Get('messages/:id/poll')
  poll(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.getPoll(me, id);
  }

  @Post('messages/:id/poll/vote')
  votePoll(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VoteDto,
  ) {
    return this.adv.votePoll(me, id, dto);
  }

  // ---------- threads ----------
  @Get('conversations/:id/threads/:rootId')
  thread(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('rootId', ParseIntPipe) rootId: number,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adv.listThread(me, id, rootId,
      before ? parseInt(before, 10) : undefined,
      limit ? parseInt(limit, 10) : 50);
  }

  // ---------- receipts ----------
  @Post('messages/delivered')
  delivered(@CurrentUser() me: AuthUser, @Body('messageIds') messageIds: number[]) {
    if (!Array.isArray(messageIds)) throw new BadRequestException('messageIds must be an array');
    return this.adv.markDelivered(me, messageIds);
  }

  @Get('conversations/:id/receipts')
  receipts(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.receiptStatus(me, id);
  }

  // ---------- clear / export / global search ----------
  @Post('conversations/:id/clear')
  clearChat(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.clearChat(me, id);
  }

  @Get('conversations/:id/export')
  exportChat(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.exportChat(me, id);
  }

  @Get('search')
  searchAll(
    @CurrentUser() me: AuthUser,
    @Query('q') q: string,
    @Query('msgType') msgType?: string,
    @Query('fromUserId') fromUserId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('hasMedia') hasMedia?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adv.searchAllChats(me, q ?? '', {
      msgType, fromUserId: fromUserId ? parseInt(fromUserId, 10) : undefined,
      dateFrom, dateTo, hasMedia: hasMedia === 'true',
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('conversations/:id/media/:kind')
  convMedia(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('kind') kind: string,
  ) {
    if (!['media', 'files', 'links'].includes(kind)) {
      throw new BadRequestException('kind must be media|files|links');
    }
    return this.adv.conversationMedia(me, id, kind as 'media' | 'files' | 'links');
  }

  // ---------- group administration ----------
  @Post('conversations/:id/invites')
  createInvite(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { maxUses?: number; expiresInHours?: number },
  ) {
    return this.adv.createInvite(me, id, body ?? {});
  }

  @Get('conversations/:id/invites')
  listInvites(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.listInvites(me, id);
  }

  @Delete('conversations/:id/invites/:inviteId')
  revokeInvite(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('inviteId', ParseIntPipe) inviteId: number,
  ) {
    return this.adv.revokeInvite(me, id, inviteId);
  }

  @Post('invites/:token/join')
  joinInvite(@CurrentUser() me: AuthUser, @Param('token') token: string) {
    return this.adv.joinByInvite(me, token);
  }

  @Get('conversations/:id/join-requests')
  joinRequests(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.listJoinRequests(me, id);
  }

  @Post('conversations/:id/join-requests/:requestId')
  decideJoin(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('requestId', ParseIntPipe) requestId: number,
    @Body('approve') approve: boolean,
  ) {
    return this.adv.decideJoinRequest(me, id, requestId, !!approve);
  }

  @Put('conversations/:id/members/:userId/role')
  memberRole(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: SetRoleDto,
  ) {
    return this.adv.setMemberRole(me, id, userId, dto.role);
  }

  @Get('conversations/:id/members/search')
  memberSearch(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('q') q: string,
  ) {
    return this.adv.searchMembers(me, id, q ?? '');
  }

  @Post('conversations/:id/announce')
  announce(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('content') content: string,
  ) {
    if (!content?.trim()) throw new BadRequestException('content required');
    return this.adv.announce(me, id, content);
  }

  // ---------- calls ----------
  @Post('conversations/:id/calls')
  startCall(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('callType') callType: string,
  ) {
    if (!['VOICE', 'VIDEO'].includes(callType)) {
      throw new BadRequestException('callType must be VOICE or VIDEO');
    }
    return this.adv.startCall(me, id, callType as 'VOICE' | 'VIDEO');
  }

  @Post('calls/:id/answer')
  answerCall(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.answerCall(me, id);
  }

  @Post('calls/:id/reject')
  rejectCall(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.rejectCall(me, id);
  }

  @Post('calls/:id/end')
  endCall(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.endCall(me, id);
  }

  @Post('calls/:id/signal')
  signalCall(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { targetUserId: number; data: unknown },
  ) {
    return this.adv.signalCall(me, id, Number(body.targetUserId), body.data);
  }

  @Get('calls')
  calls(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.adv.callHistory(me, limit ? parseInt(limit, 10) : 50);
  }

  // ---------- business chat ----------
  @Get('businesses/:id/chat-settings')
  bizChatSettings(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.getBusinessChatSettings(me.id, id);
  }

  @Put('businesses/:id/chat-settings')
  updateBizChatSettings(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BusinessChatSettingsDto,
  ) {
    return this.adv.updateBusinessChatSettings(me.id, id, dto);
  }

  @Get('businesses/:id/chat-agents')
  bizAgents(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.listBusinessAgents(me.id, id);
  }

  @Post('businesses/:id/chat-agents')
  addBizAgent(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { userId: number; isPrimary?: boolean },
  ) {
    return this.adv.addBusinessAgent(me.id, id, Number(body.userId), !!body.isPrimary);
  }

  @Delete('businesses/:id/chat-agents/:userId')
  removeBizAgent(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.adv.removeBusinessAgent(me.id, id, userId);
  }

  @Put('conversations/:id/label')
  setLabel(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('label') label: string | null,
  ) {
    return this.adv.setConversationLabel(me, id, label ?? null);
  }

  @Get('conversations/:id/label')
  getLabel(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.getConversationLabel(me, id);
  }

  @Put('conversations/:id/assign')
  assign(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('agentUserId') agentUserId: number | null,
  ) {
    return this.adv.assignConversation(me, id, agentUserId ?? null);
  }

  @Get('conversations/:id/assignment')
  assignment(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.getAssignment(me, id);
  }

  // ---------- message requests & unread ----------
  @Post('conversations/:id/request/accept')
  acceptRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.acceptMessageRequest(me, id);
  }

  @Post('conversations/:id/request/decline')
  declineRequest(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('spam') spam?: boolean,
  ) {
    return this.adv.declineMessageRequest(me, id, !!spam);
  }

  @Post('conversations/:id/unread')
  markUnread(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.markConversationUnread(me, id);
  }

  // ---------- messenger notes (24h) ----------
  @Get('notes')
  notes(@CurrentUser() me: AuthUser) {
    return this.adv.listNotes(me);
  }

  @Put('notes/me')
  setNote(@CurrentUser() me: AuthUser, @Body('content') content?: string) {
    return this.adv.setMyNote(me, content);
  }

  @Delete('notes/me')
  clearNote(@CurrentUser() me: AuthUser) {
    return this.adv.clearMyNote(me);
  }

  // ---------- encryption devices & key packages ----------
  @Post('encryption/devices')
  registerDevice(@CurrentUser() me: AuthUser, @Body() body: {
    deviceId: string; label?: string; publicKey: string; algorithm?: string;
  }) {
    return this.adv.registerDevice(me, body);
  }

  @Get('encryption/devices')
  myDevices(@CurrentUser() me: AuthUser) {
    return this.adv.listDevices(me);
  }

  @Get('users/:userId/encryption/devices')
  userDevices(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.adv.listDevices(me, userId);
  }

  @Post('encryption/devices/:id/revoke')
  revokeDevice(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.revokeDevice(me, id);
  }

  @Post('encryption/users/:userId/devices/:deviceId/verify')
  verifyDevice(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Param('deviceId') deviceId: string,
  ) {
    return this.adv.verifyDevice(me, userId, deviceId);
  }

  @Post('encryption/key-packages')
  uploadKeyPackage(@CurrentUser() me: AuthUser, @Body() body: {
    conversationId: number; recipientUserId: number; algorithm: string; ciphertext: string;
  }) {
    return this.adv.uploadKeyPackage(me, body);
  }

  @Get('conversations/:id/key-packages')
  keyPackages(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.adv.fetchKeyPackages(me, id);
  }
}
