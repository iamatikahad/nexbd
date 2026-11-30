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
import { SocialService } from './social.service';
import { CreateCommentDto, CreatePostDto, CreateStoryDto } from './dto/social.dto';

@ApiTags('social')
@ApiBearerAuth()
@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  // posts
  @Get('posts/feed')
  feed(@CurrentUser() me: AuthUser, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    return this.social.feed(me, cursor ? parseInt(cursor, 10) : undefined, limit ? parseInt(limit, 10) : 20);
  }

  @Post('posts')
  createPost(@CurrentUser() me: AuthUser, @Body() dto: CreatePostDto) {
    return this.social.createPost(me, dto);
  }

  // must precede posts/:id — 'saved'/'archived' would otherwise parse as an int id
  @Get('posts/saved')
  saved(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.social.savedPosts(me, limit ? parseInt(limit, 10) : 20);
  }

  @Get('posts/archived')
  archived(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.social.archivedPosts(me, limit ? parseInt(limit, 10) : 50);
  }

  @Get('posts/:id')
  getPost(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.getPost(id, me.id);
  }

  @Delete('posts/:id')
  deletePost(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.deletePost(me, id);
  }

  @Get('users/:id/posts')
  userPosts(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Query('limit') limit?: string) {
    return this.social.userPosts(me, id, limit ? parseInt(limit, 10) : 20);
  }

  @Post('posts/:id/like')
  like(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.toggleLike(me, id);
  }

  @Post('posts/:id/share')
  share(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.sharePost(me, id);
  }

  @Post('posts/:id/save')
  save(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.toggleSave(me, id);
  }

  // reactions & post management
  @Post('posts/:id/react')
  react(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('reaction') reaction: string) {
    return this.social.setReaction(me, id, reaction);
  }

  @Delete('posts/:id/react')
  unreact(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.removeReaction(me, id);
  }

  @Get('posts/:id/reactions')
  reactions(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.reactionSummary(id, me.id);
  }

  @Put('posts/:id')
  editPost(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
    @Body() dto: { text?: string; visibility?: string }) {
    return this.social.editPost(me, id, dto);
  }

  @Post('posts/:id/pin')
  pinPost(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('value') value?: boolean) {
    return this.social.setPostFlag(me, id, 'pin', value !== false);
  }

  @Post('posts/:id/archive')
  archivePost(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('value') value?: boolean) {
    return this.social.setPostFlag(me, id, 'archive', value !== false);
  }

  @Delete('posts/:id/permanent')
  permanentDelete(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.permanentDeletePost(me, id);
  }

  // comments
  @Get('posts/:id/comments')
  comments(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Query('limit') limit?: string) {
    return this.social.listComments(id, me.id, limit ? parseInt(limit, 10) : 50);
  }

  @Post('posts/:id/comments')
  addComment(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: CreateCommentDto) {
    return this.social.addComment(me, id, dto);
  }

  @Delete('comments/:id')
  deleteComment(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.deleteComment(me, id);
  }

  // follows
  @Post('users/:id/follow')
  follow(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.toggleFollow(me, id);
  }

  @Get('users/:id/following')
  following(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.following(me, id);
  }

  @Get('users/:id/followers')
  followers(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.followers(me, id);
  }

  @Get('me/following')
  myFollowing(@CurrentUser() me: AuthUser) {
    return this.social.following(me, me.id);
  }

  // stories
  @Post('stories')
  createStory(@CurrentUser() me: AuthUser, @Body() dto: CreateStoryDto) {
    return this.social.createStory(me, dto);
  }

  @Get('stories')
  stories(@CurrentUser() me: AuthUser) {
    return this.social.activeStories(me);
  }

  @Post('stories/:id/view')
  viewStory(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.viewStory(me, id);
  }

  // discovery
  @Get('hashtags/trending')
  trending() {
    return this.social.trendingHashtags();
  }

  @Get('hashtags/:tag/posts')
  byTag(@Param('tag') tag: string, @Query('limit') limit?: string) {
    return this.social.postsByHashtag(tag, limit ? parseInt(limit, 10) : 20);
  }

  // story reactions
  @Post('stories/:id/react')
  reactStory(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
             @Body('reaction') reaction?: string) {
    return this.social.reactToStory(me, id, reaction ?? '❤️');
  }

  @Get('stories/:id/reactions')
  storyReactions(@Param('id', ParseIntPipe) id: number) {
    return this.social.storyReactions(id);
  }

  // activity & mentions feeds
  @Get('activity')
  activity(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.social.activityFeed(me, limit ? parseInt(limit, 10) : 30);
  }

  @Get('mentions')
  mentions(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.social.mentionsFeed(me, limit ? parseInt(limit, 10) : 30);
  }

  // live streaming (self-hosted LiveKit)
  @Post('live/start')
  startLive(@CurrentUser() me: AuthUser, @Body('title') title: string) {
    return this.social.startLive(me, title);
  }

  @Get('live/active')
  activeLive() { return this.social.activeLive(); }

  @Post('live/:id/end')
  endLive(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.social.endLive(me, id);
  }

  @Get('live/token')
  liveToken(@CurrentUser() me: AuthUser, @Query('room') room: string,
            @Query('publish') publish?: string) {
    return this.social.liveToken(me, room, publish === '1' || publish === 'true');
  }
}
