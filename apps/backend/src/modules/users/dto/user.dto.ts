import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUrl, Length, Matches, Max, Min, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 50)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 50)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-zA-Z0-9_]+$/, { message: 'Username may contain letters, numbers, underscore' })
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^(https?:\/\/|\/api\/media\/)/, { message: 'Must be a media path or URL' })
  avatarUrl?: string;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((o, v) => v !== undefined && v !== null)
  @IsString()
  @Matches(/^(https?:\/\/|\/api\/media\/)/, { message: 'Must be a media path or URL' })
  coverUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(\d{1,3},){1,2}\d{1,3}$|^(top|center|bottom)$/)
  coverPosition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(\d{1,3},){1,2}\d{1,3}$|^(top|center|bottom)$/)
  avatarPosition?: string;

  @ApiPropertyOptional({ enum: ['bn', 'en'] })
  @IsOptional()
  @IsIn(['bn', 'en'])
  locale?: string;
}

export class ExtendedProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 10)
  dateOfBirth?: string; // YYYY-MM-DD

  @ApiPropertyOptional({ enum: ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT'] })
  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT'])
  gender?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 100)
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 100)
  profession?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 200)
  education?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  website?: string;

  @ApiPropertyOptional({ description: 'JSON object of social links' })
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  socialLinks?: string;

  @ApiPropertyOptional({ description: 'JSON array of interest strings' })
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  interests?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 30)
  relationshipStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 150)
  customStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 30)
  profileTheme?: string;

  @ApiPropertyOptional({ enum: ['EVERYONE', 'FRIENDS', 'NOBODY'] })
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'NOBODY'])
  phoneVisibility?: string;

  @ApiPropertyOptional({ enum: ['EVERYONE', 'FRIENDS', 'NOBODY'] })
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'NOBODY'])
  birthdayVisibility?: string;

  @ApiPropertyOptional({ enum: ['EVERYONE', 'FRIENDS', 'NOBODY'] })
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'NOBODY'])
  friendsVisibility?: string;
}

export class ChangePasswordDto {
  @ApiPropertyOptional()
  @IsString()
  currentPassword: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(8, 128)
  newPassword: string;
}

export class PrivacySettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'PRIVATE'])
  profileVisibility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'PRIVATE'])
  lastSeenVisibility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'PRIVATE'])
  onlineStatusVisibility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS', 'NOBODY'])
  storyVisibility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  messageRequestsFrom?: 'EVERYONE' | 'FRIENDS' | 'NOBODY';
}

export class TempAvatarDto {
  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  mediaId!: number;

  /** Lifetime in hours: 1 (1h), 24 (1d), 168 (1w), or custom up to ~1 year. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8760)
  ttlHours?: number;
}

export class ProfessionalDto {
  @ApiPropertyOptional()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 60)
  category?: string;
}

export class ProfileLockDto {
  @ApiPropertyOptional()
  @IsBoolean()
  locked!: boolean;
}
