import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';

// Bangladesh mobile: 01[3-9]XXXXXXXX, also accepts 8801XXXXXXXXX / +8801XXXXXXXXX
export const BD_PHONE_REGEX = /^\+?(?:880)?0?1[3-9]\d{8}$/;

export class RegisterPhoneDto {
  @ApiProperty({ example: '01712345678', description: 'Bangladesh mobile number' })
  @IsString()
  @Matches(BD_PHONE_REGEX, { message: 'Invalid Bangladesh phone number' })
  phone: string;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  displayName?: string;
}

export class RegisterEmailDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  displayName?: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @Matches(BD_PHONE_REGEX, { message: 'Invalid Bangladesh phone number' })
  phone: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  otp: string;
}

export class LoginDto {
  @ApiProperty({ description: 'Phone number, email, or username' })
  @IsString()
  identifier: string;

  @ApiProperty()
  @IsString()
  password: string;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  refreshToken: string;
}

export class DeviceInfoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  platform?: string;
}
