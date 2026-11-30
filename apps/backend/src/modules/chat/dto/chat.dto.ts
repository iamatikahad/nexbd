import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export class CreateConversationDto {
  @ApiPropertyOptional({ enum: ['DIRECT', 'GROUP', 'COMMUNITY'] })
  @IsOptional()
  @IsIn(['DIRECT', 'GROUP', 'COMMUNITY'])
  type?: 'DIRECT' | 'GROUP' | 'COMMUNITY';

  @ApiPropertyOptional({ description: 'For DIRECT: the other user id' })
  @IsOptional()
  @IsInt()
  userId?: number;

  @ApiPropertyOptional({ type: [Number], description: 'For GROUP: member user ids' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  memberIds?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @ApiPropertyOptional({ description: 'Seconds until messages disappear; 0 = off' })
  @IsOptional()
  @IsInt()
  @Min(0)
  disappearingSeconds?: number;
}

export class PollOptionDto {
  @ApiProperty()
  @IsString()
  @Length(1, 500)
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  correctOptionIndex?: number;
}

export class SendMessageDto {
  @ApiPropertyOptional({ enum: ['TEXT', 'IMAGE', 'VIDEO', 'VOICE', 'FILE', 'AUDIO', 'LOCATION', 'CONTACT', 'STICKER',
    'POLL', 'QUIZ', 'PRODUCT', 'ORDER', 'MINIAPP', 'PAYMENT_REQUEST', 'BUSINESS_CARD', 'LIVE_LOCATION', 'SYSTEM'] })
  @IsOptional()
  @IsIn(['TEXT', 'IMAGE', 'VIDEO', 'VOICE', 'FILE', 'AUDIO', 'LOCATION', 'CONTACT', 'STICKER',
    'POLL', 'QUIZ', 'PRODUCT', 'ORDER', 'MINIAPP', 'PAYMENT_REQUEST', 'BUSINESS_CARD', 'LIVE_LOCATION', 'SYSTEM'])
  msgType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 8000)
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  mediaId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  replyToId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  locationLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  locationLng?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationName?: string;

  @ApiPropertyOptional({ description: 'Client-generated id for offline-queue dedupe' })
  @IsOptional()
  @IsString()
  @Length(1, 64)
  clientMsgId?: string;

  @ApiPropertyOptional({ description: 'Thread root message id' })
  @IsOptional()
  @IsInt()
  threadRootId?: number;

  @ApiPropertyOptional({ description: 'Send without notification' })
  @IsOptional()
  @IsBoolean()
  silent?: boolean;

  @ApiPropertyOptional({ description: 'For CONTACT/BUSINESS_CARD: target user id' })
  @IsOptional()
  @IsInt()
  contactUserId?: number;

  @ApiPropertyOptional({ enum: ['PRODUCT', 'ORDER', 'MINIAPP', 'PAYMENT', 'BUSINESS_CARD'] })
  @IsOptional()
  @IsIn(['PRODUCT', 'ORDER', 'MINIAPP', 'PAYMENT', 'BUSINESS_CARD'])
  refType?: string;

  @ApiPropertyOptional({ description: 'Referenced entity id (product/order/miniapp/payment/business)' })
  @IsOptional()
  @IsInt()
  refId?: number;

  @ApiPropertyOptional({ type: [PollOptionDto], description: 'Poll/quiz options for POLL/QUIZ messages' })
  @IsOptional()
  @IsArray()
  pollOptions?: PollOptionDto[];

  @ApiPropertyOptional({ description: 'Poll question (defaults to content)' })
  @IsOptional()
  @IsString()
  @Length(1, 1000)
  pollQuestion?: string;

  @ApiPropertyOptional({ description: 'Allow multiple poll answers' })
  @IsOptional()
  allowMultiple?: boolean;

  @ApiPropertyOptional({ description: 'Quiz: index of correct option' })
  @IsOptional()
  @IsInt()
  correctOptionIndex?: number;
}

export class EditMessageDto {
  @ApiProperty()
  @IsString()
  @Length(1, 4000)
  content: string;
}

export class AddMembersDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  userIds: number[];
}

export class UpdateMemberPrefsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMuted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @ApiPropertyOptional({ description: 'ISO timestamp; mute until this time' })
  @IsOptional()
  @IsString()
  mutedUntil?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  wallpaper?: string;

  @ApiPropertyOptional({ enum: ['ALL', 'MENTIONS', 'NONE'] })
  @IsOptional()
  @IsIn(['ALL', 'MENTIONS', 'NONE'])
  notifyMode?: string;

  @ApiPropertyOptional({ description: 'Per-conversation nickname for a DIRECT chat contact' })
  @IsOptional()
  @IsString()
  @Length(0, 100)
  nickname?: string;

  @ApiPropertyOptional({ description: 'Per-conversation quick-reaction emoji' })
  @IsOptional()
  @IsString()
  @Length(0, 10)
  quickEmoji?: string;

  @ApiPropertyOptional({ description: 'Disappearing messages TTL in seconds; null disables', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2592000)
  disappearingSeconds?: number | null;
}

export class FolderDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  name: string;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  conversationIds?: number[];
}

export class ScheduleMessageDto extends SendMessageDto {
  @ApiProperty()
  @IsString()
  @IsDateString()
  sendAt!: string; // ISO timestamp
}

export class VoteDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  optionIds: number[];
}

export class SetRoleDto {
  @ApiProperty({ enum: ['ADMIN', 'MEMBER'] })
  @IsIn(['ADMIN', 'MEMBER'])
  role: 'ADMIN' | 'MEMBER';
}

export class BusinessChatSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoReplyEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  welcomeMessage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  awayMessage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 10)
  awayFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 10)
  awayTo?: string;

  @ApiPropertyOptional({ description: 'JSON array of {label,text}' })
  @IsOptional()
  @IsString()
  quickReplies?: string;
}

export class UpdateConversationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['EVERYONE', 'ADMINS'])
  postPermission?: 'EVERYONE' | 'ADMINS';

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  disappearingSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  avatarUrl?: string;

  @ApiPropertyOptional({ description: 'Require admin approval for invite-link joins' })
  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;
}
