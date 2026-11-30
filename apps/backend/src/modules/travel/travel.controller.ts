import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { TravelService } from './travel.service';

@ApiTags('travel')
@ApiBearerAuth()
@Controller('travel')
export class TravelController {
  constructor(private readonly tv: TravelService) {}

  @Public() @Get('hotels') hotels(@Query('districtId') did?: string, @Query('search') search?: string,
      @Query('minPrice') minp?: string, @Query('maxPrice') maxp?: string) {
    return this.tv.listHotels({
      districtId: did ? +did : undefined, search,
      minPrice: minp ? +minp : undefined, maxPrice: maxp ? +maxp : undefined,
    });
  }
  @Public() @Get('hotels/:id') hotel(@Param('id', ParseIntPipe) id: number) { return this.tv.getHotel(id); }
  @Post('hotels') upsertHotel(@CurrentUser() me: AuthUser, @Body() dto: any & { id?: number }) {
    return this.tv.upsertHotel(me, dto.id ?? null, dto);
  }
  @Put('hotels/:id') updateHotel(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.tv.upsertHotel(me, id, dto);
  }

  @Post('bookings') createBooking(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.tv.createBookingRequest(me, dto); }
  @Get('bookings') myBookings(@CurrentUser() me: AuthUser, @Query('type') type?: string) { return this.tv.myBookings(me, type); }
  @Post('bookings/:id/cancel') cancel(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.tv.cancelBooking(me, id); }
}
