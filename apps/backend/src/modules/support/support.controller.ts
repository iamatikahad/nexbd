import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { Roles } from '../../common/decorators';
import { SupportService } from './support.service';

@ApiTags('support')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Public()
  @Get('faqs')
  faqs(@Query('category') category?: string) {
    return this.support.faqs(category);
  }

  @Post('tickets')
  createTicket(@CurrentUser() me: AuthUser, @Body() body: { subject: string; category?: string; priority?: string; message: string }) {
    return this.support.createTicket(me, body);
  }

  @Get('tickets')
  tickets(@CurrentUser() me: AuthUser) {
    return this.support.listTickets(me);
  }

  @Get('tickets/:id')
  ticket(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.support.getTicket(me, id);
  }

  @Post('tickets/:id/replies')
  reply(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('message') message: string) {
    return this.support.reply(me, id, message);
  }

  @Post('tickets/:id/close')
  close(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.support.closeTicket(me, id);
  }

  // ---------- Admin ----------
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Get('admin/faqs')
  adminFaqs() {
    return this.support.adminFaqs();
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Post('admin/faqs')
  createFaq(@Body() body: { category?: string; question: string; answer: string; sortOrder?: number }) {
    return this.support.createFaq(body);
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Get('admin/tickets')
  adminTickets(@Query('status') status?: string) {
    return this.support.adminTickets(status);
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Post('admin/tickets/:id/status')
  adminStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.support.adminSetStatus(me, id, status);
  }
}
