import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public, Roles } from '../../common/decorators';
import { CurrentUser } from '../../common/current-user.decorator';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { SpecialDaysService, SpecialDayDto } from './specialdays.service';

@ApiTags('special-days')
@Controller()
export class SpecialDaysController {
  constructor(private readonly svc: SpecialDaysService) {}

  @Public()
  @Get('special-days/today')
  today() {
    return this.svc.today();
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Get('admin/special-days')
  list() {
    return this.svc.list();
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Post('admin/special-days')
  create(@CurrentUser() me: AuthUser, @Body() dto: SpecialDayDto) {
    return this.svc.create(me, dto);
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Put('admin/special-days/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: SpecialDayDto) {
    return this.svc.update(id, dto);
  }

  @Roles('ADMIN', 'SUPER_ADMIN')
  @Delete('admin/special-days/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.svc.remove(id);
  }
}
