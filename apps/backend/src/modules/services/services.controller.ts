import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { ServicesService } from './services.service';

@ApiTags('services')
@ApiBearerAuth()
@Controller()
export class ServicesController {
  constructor(private readonly svc: ServicesService) {}

  @Public() @Get('services/categories') categories() { return this.svc.listCategories(); }
  @Post('services/categories/seed') seed() { return this.svc.seedCategories(); }

  @Public() @Get('services/providers') providers(@Query('categoryId') cid?: string,
      @Query('districtId') did?: string, @Query('upazilaId') uid?: string, @Query('search') search?: string) {
    return this.svc.listProviders({
      categoryId: cid ? +cid : undefined, districtId: did ? +did : undefined,
      upazilaId: uid ? +uid : undefined, search,
    });
  }
  @Get('services/providers/me') myProvider(@CurrentUser() me: AuthUser) { return this.svc.myProviderProfile(me); }
  @Get('services/providers/me/bookings') providerBookings(@CurrentUser() me: AuthUser) { return this.svc.providerBookings(me); }
  @Public() @Get('services/providers/:id') provider(@Param('id', ParseIntPipe) id: number) { return this.svc.getProvider(id); }
  @Post('services/providers') registerProvider(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.svc.registerProvider(me, dto); }
  @Post('services/providers/:id/status') setProviderStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.svc.setProviderStatus(me, id, status);
  }

  @Post('services/bookings') book(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.svc.book(me, dto); }
  @Get('services/bookings') myBookings(@CurrentUser() me: AuthUser) { return this.svc.myBookings(me); }
  @Put('services/bookings/:id') updateBooking(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.svc.updateBooking(me, id, status);
  }

  @Get('services/bills') myBills(@CurrentUser() me: AuthUser) { return this.svc.myBills(me); }
  @Post('services/bills') addBill(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.svc.addBill(me, dto); }
  @Post('services/bills/:id/pay') payBill(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.svc.payBill(me, id); }
}
