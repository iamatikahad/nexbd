import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { DocumentsService } from './documents.service';

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly docs: DocumentsService) {}

  @Get() list(@CurrentUser() me: AuthUser) { return this.docs.list(me); }
  @Post() add(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.docs.add(me, dto); }
  @Delete(':id') remove(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.docs.remove(me, id); }
  @Get(':id/access') access(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.docs.access(me, id); }
}
