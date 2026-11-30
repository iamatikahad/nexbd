import {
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
import { UsersService } from './users.service';
import {
  ChangePasswordDto,
  ExtendedProfileDto,
  PrivacySettingsDto,
  ProfessionalDto,
  ProfileLockDto,
  TempAvatarDto,
  UpdateProfileDto,
} from './dto/user.dto';
import { Roles } from '../../common/decorators';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.users.getMe(user);
  }

  @Put('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user, dto);
  }

  @Post('me/change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(user, dto);
  }

  @Get('me/privacy')
  privacy(@CurrentUser() user: AuthUser) {
    return this.users.getPrivacy(user);
  }

  @Put('me/privacy')
  updatePrivacy(@CurrentUser() user: AuthUser, @Body() dto: PrivacySettingsDto) {
    return this.users.updatePrivacy(user, dto);
  }

  @Get('me/devices')
  devices(@CurrentUser() user: AuthUser) {
    return this.users.listDevices(user);
  }

  @Delete('me/devices/:id')
  removeDevice(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.removeDevice(user, id);
  }

  @Get('me/login-history')
  history(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    return this.users.loginHistory(user, limit ? parseInt(limit, 10) : 20);
  }

  @Post('me/delete-request')
  deleteRequest(@CurrentUser() user: AuthUser, @Body('reason') reason?: string) {
    return this.users.requestAccountDeletion(user, reason);
  }

  @Get('search')
  search(@Query('q') q: string, @Query('limit') limit?: string) {
    return this.users.searchUsers(q ?? '', limit ? parseInt(limit, 10) : 20);
  }

  // ---------- Location / presence ----------
  @Put('me/location')
  updateLocation(@CurrentUser() user: AuthUser, @Body() body: { lat: number; lng: number }) {
    return this.users.updateLocation(user, Number(body.lat), Number(body.lng));
  }

  @Get('nearby')
  nearby(@CurrentUser() user: AuthUser, @Query('lat') lat?: string, @Query('lng') lng?: string,
         @Query('radiusKm') radiusKm?: string) {
    return this.users.nearbyFriends(user, Number(lat), Number(lng),
      radiusKm ? parseInt(radiusKm, 10) : 25);
  }

  @Get('online')
  online(@Query('ids') ids?: string) {
    const list = (ids ?? '').split(',').map((s) => parseInt(s, 10)).filter((n) => n > 0);
    return this.users.onlineStatus(list);
  }

  // ---------- Verification ----------
  @Post('me/verify')
  requestVerify(@CurrentUser() user: AuthUser, @Body() body: { type?: string; note?: string }) {
    return this.users.requestVerification(user, body.type ?? 'PROFILE', body.note);
  }

  @Get('me/verification')
  verification(@CurrentUser() user: AuthUser) {
    return this.users.verificationStatus(user);
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Get('verifications/pending')
  pendingVerifications() {
    return this.users.pendingVerifications();
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Post('verifications/:id/review')
  reviewVerification(@CurrentUser() admin: AuthUser, @Param('id', ParseIntPipe) id: number,
                     @Body('approve') approve: boolean) {
    return this.users.reviewVerification(admin.id, id, !!approve);
  }

  // ---------- Profile QR ----------
  @Get('me/qr')
  profileQr(@CurrentUser() user: AuthUser) {
    return this.users.profileQr(user);
  }

  // ---------- Extended profile ----------
  @Get('me/profile-full')
  extendedProfile(@CurrentUser() user: AuthUser) {
    return this.users.getExtendedProfile(user);
  }

  @Put('me/profile-full')
  updateExtended(@CurrentUser() user: AuthUser, @Body() dto: ExtendedProfileDto) {
    return this.users.updateExtendedProfile(user, dto);
  }

  @Get(':id/profile')
  publicProfile(@CurrentUser() viewer: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.getPublicProfile(viewer, id);
  }

  // ---------- Profile photo ----------
  @Post('me/avatar')
  setAvatar(@CurrentUser() user: AuthUser, @Body('mediaId') mediaId: number) {
    return this.users.setAvatar(user, Number(mediaId));
  }

  @Delete('me/avatar')
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.users.removeAvatar(user);
  }

  @Get('me/photo-history')
  photoHistory(@CurrentUser() user: AuthUser) {
    return this.users.photoHistory(user);
  }

  // ---------- Featured items ----------
  @Get('me/featured')
  featured(@CurrentUser() user: AuthUser) {
    return this.users.featured(user);
  }

  @Post('me/featured')
  addFeatured(@CurrentUser() user: AuthUser, @Body() body: { itemType: string; itemId: number }) {
    return this.users.addFeatured(user, body.itemType, Number(body.itemId));
  }

  @Delete('me/featured/:itemType/:itemId')
  removeFeatured(
    @CurrentUser() user: AuthUser,
    @Param('itemType') itemType: string,
    @Param('itemId', ParseIntPipe) itemId: number,
  ) {
    return this.users.removeFeatured(user, itemType, itemId);
  }

  // ---------- Username / vanity URL ----------
  @Get('check-username')
  checkUsername(@CurrentUser() user: AuthUser, @Query('username') username: string) {
    return this.users.checkUsername(username ?? '', user.id);
  }

  @Get('by-username/:username')
  byUsername(@CurrentUser() viewer: AuthUser, @Param('username') username: string) {
    return this.users.getUserByUsername(viewer, username);
  }

  // ---------- Temporary avatar ----------
  @Post('me/avatar/temp')
  setTempAvatar(@CurrentUser() user: AuthUser, @Body() dto: TempAvatarDto) {
    return this.users.setTempAvatar(user, Number(dto.mediaId), dto.ttlHours ?? 24);
  }

  @Delete('me/avatar/temp')
  clearTempAvatar(@CurrentUser() user: AuthUser) {
    return this.users.clearTempAvatar(user);
  }

  // ---------- Professional mode & profile lock ----------
  @Put('me/professional')
  setProfessional(@CurrentUser() user: AuthUser, @Body() dto: ProfessionalDto) {
    return this.users.setProfessional(user, !!dto.enabled, dto.category);
  }

  @Get('me/professional/stats')
  professionalStats(@CurrentUser() user: AuthUser) {
    return this.users.professionalStats(user);
  }

  @Put('me/profile-lock')
  setProfileLock(@CurrentUser() user: AuthUser, @Body() dto: ProfileLockDto) {
    return this.users.setProfileLock(user, !!dto.locked);
  }
}
