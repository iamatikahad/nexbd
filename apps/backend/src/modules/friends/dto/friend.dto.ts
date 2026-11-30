import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Min, ValidateNested } from 'class-validator';

export class SendFriendRequestDto {
  @ApiProperty({ description: 'Target user id' })
  @IsInt()
  @Min(1)
  userId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  message?: string;
}

export class RespondFriendRequestDto {
  @ApiProperty({ enum: ['ACCEPTED', 'DECLINED'] })
  @IsIn(['ACCEPTED', 'DECLINED'])
  action: 'ACCEPTED' | 'DECLINED';
}

export class BlockUserDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  userId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;
}

export class CreateContactGroupDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  name: string;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  memberIds?: number[];
}

export class ContactSyncItemDto {
  @ApiProperty()
  @IsString()
  @Length(5, 32)
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 120)
  name?: string;
}

export class SyncContactsDto {
  @ApiProperty({ type: [ContactSyncItemDto] })
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => ContactSyncItemDto)
  contacts: ContactSyncItemDto[];
}
