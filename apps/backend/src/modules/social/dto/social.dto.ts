import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';

export class CreatePostDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 5000)
  text?: string;

  @ApiPropertyOptional({ type: [Number], description: 'media_files ids' })
  @IsOptional()
  @IsArray()
  mediaIds?: number[];

  @ApiPropertyOptional({ enum: ['TEXT', 'PHOTO', 'VIDEO', 'MIXED', 'REPOST'] })
  @IsOptional()
  @IsIn(['TEXT', 'PHOTO', 'VIDEO', 'MIXED', 'REPOST'])
  postType?: string;

  @ApiPropertyOptional({ enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] })
  @IsOptional()
  @IsIn(['PUBLIC', 'FRIENDS', 'PRIVATE'])
  visibility?: string;
}

export class CreateCommentDto {
  @ApiProperty()
  @IsString()
  @Length(1, 2000)
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  parentId?: number;
}

export class CreateStoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  mediaId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  caption?: string;

  @ApiPropertyOptional({ enum: ['EVERYONE', 'FRIENDS'], default: 'EVERYONE' })
  @IsOptional()
  @IsIn(['EVERYONE', 'FRIENDS'])
  visibility?: string;

  @ApiPropertyOptional({ description: 'Hours until expiry (default 24)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  expiresInHours?: number;
}
