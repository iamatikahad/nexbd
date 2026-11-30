import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { AiService } from './ai.service';
import { AiGateway } from './ai.gateway';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly gateway: AiGateway,
  ) {}

  @Public() @Get('status') status() { return this.ai.status(); }

  @Get('conversations') conversations(@CurrentUser() me: AuthUser) { return this.ai.listConversations(me); }
  @Post('conversations') createConversation(@CurrentUser() me: AuthUser, @Body('title') title?: string) {
    return this.ai.createConversation(me, title);
  }
  @Get('conversations/:id/messages') messages(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.ai.messages(me, id);
  }
  @Post('conversations/:id/messages') send(@CurrentUser() me: AuthUser,
      @Param('id', ParseIntPipe) id: number, @Body() dto: { content: string; feature?: string }) {
    return this.ai.send(me, id, dto.content, dto.feature ?? 'CHAT');
  }
  // SSE streaming endpoint — GET because @Sse uses GET. Params in query string.
  @Sse('conversations/:id/messages/stream')
  stream(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
      @Query('content') content: string, @Query('feature') feature?: string,
      @Query('mood') mood?: string, @Query('model') model?: string): Observable<Record<string, unknown>> {
    return this.ai.streamReply(me, id, content ?? '', feature ?? 'CHAT', mood ?? 'neutral', model || undefined) as unknown as Observable<Record<string, unknown>>;
  }

  @Get('usage') usage(@CurrentUser() me: AuthUser) { return this.ai.usage(me); }
}
