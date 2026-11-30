import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { EntertainmentService } from './entertainment.service';

@ApiTags('entertainment')
@ApiBearerAuth()
@Controller()
export class EntertainmentController {
  constructor(private readonly ent: EntertainmentService) {}

  @Public() @Get('videos/feed') feed(@Query('cursor') cursor?: string) { return this.ent.videoFeed({ cursor: cursor ? +cursor : undefined }); }
  @Get('videos/me') myVideos(@CurrentUser() me: AuthUser) { return this.ent.myVideos(me); }
  @Post('videos') registerVideo(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.ent.registerVideo(me, dto); }
  @Post('videos/:id/ready') markReady(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.ent.markVideoReady(me, id); }
  @Delete('videos/:id') deleteVideo(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.ent.deleteVideo(me, id); }

  @Public() @Get('podcasts') podcasts() { return this.ent.listPodcasts(); }
  @Public() @Get('podcasts/:id') podcast(@Param('id', ParseIntPipe) id: number) { return this.ent.podcastDetail(id); }
  @Post('podcasts') createPodcast(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.ent.createPodcast(me, dto); }
  @Post('podcasts/:id/episodes') addEpisode(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.ent.addEpisode(me, id, dto);
  }

  @Public() @Get('live') live() { return this.ent.listLive(); }
  @Post('live') schedule(@CurrentUser() me: AuthUser, @Body('title') title: string) { return this.ent.scheduleStream(me, title); }
  @Get('live/me') myStreams(@CurrentUser() me: AuthUser) { return this.ent.myStreams(me); }
  @Post('live/:id/end') endStream(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.ent.endStream(me, id); }
}
