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
  Res,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { MediaService } from './media.service';

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        purpose: { type: 'string' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024 } }))
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('purpose') purpose?: string,
  ) {
    return this.media.upload(user, file, purpose ?? 'GENERAL');
  }

  /** Issue a short-lived signed URL for an authorized media resource. */
  @Get(':id/sign')
  sign(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.media.signUrl(id, user);
  }

  /**
   * Media bytes. Access via either:
   *  - a valid JWT (Authorization header), subject to per-resource ACL, or
   *  - a short-lived HMAC signature (?exp=&sig=) issued by /media/:id/sign.
   * Signed URLs bypass the JWT requirement but are bound to the media id and
   * expire; ACL is still enforced at sign time.
   */
  @Public()
  @Get(':id/content')
  async content(
    @Param('id', ParseIntPipe) id: number,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res() res: Response,
    @CurrentUser() user?: AuthUser,
  ) {
    const signed = this.media.verifySignature(id, exp, sig);
    if (!user && !signed) {
      throw new UnauthorizedException('Authentication or a valid signed URL is required');
    }
    const file = await this.media.getFileStream(id, user, signed);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', file.size);
    // Signed URLs are short-lived credentials: keep them out of shared caches.
    res.setHeader('Cache-Control', signed ? 'private, max-age=300' : 'private, no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Referrer-Policy', 'no-referrer');
    createReadStream(file.path).pipe(res);
  }

  // ---------- Photo albums ----------
  @Get('albums/me')
  listAlbums(@CurrentUser() user: AuthUser) {
    return this.media.listAlbums(user);
  }

  @Post('albums')
  createAlbum(@CurrentUser() user: AuthUser, @Body() body: { title?: string; description?: string; privacy?: string; coverMediaId?: number }) {
    return this.media.createAlbum(user, body);
  }

  @Get('albums/:id')
  getAlbum(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.media.getAlbum(user, id);
  }

  @Put('albums/:id')
  updateAlbum(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number,
    @Body() body: { title?: string; description?: string; privacy?: string; coverMediaId?: number | null }) {
    return this.media.updateAlbum(user, id, body);
  }

  @Delete('albums/:id')
  deleteAlbum(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.media.deleteAlbum(user, id);
  }

  @Post('albums/:id/photos')
  addAlbumPhotos(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number,
    @Body() body: { mediaIds?: number[] }) {
    return this.media.addAlbumPhotos(user, id, body.mediaIds ?? []);
  }

  @Delete('albums/:id/photos/:photoId')
  removeAlbumPhoto(@CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number, @Param('photoId', ParseIntPipe) photoId: number) {
    return this.media.removeAlbumPhoto(user, id, photoId);
  }

  @Put('albums/:id/photos/order')
  reorderAlbumPhotos(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number,
    @Body() body: { orderedIds?: number[] }) {
    return this.media.reorderAlbumPhotos(user, id, body.orderedIds ?? []);
  }
}
