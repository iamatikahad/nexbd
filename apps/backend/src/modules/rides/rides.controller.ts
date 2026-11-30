import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { RidesService } from './rides.service';

@ApiTags('rides')
@ApiBearerAuth()
@Controller()
export class RidesController {
  constructor(private readonly rides: RidesService) {}

  @Get('rides/estimate')
  estimate(
    @Query('pickupLat') pl: string, @Query('pickupLng') png: string,
    @Query('dropLat') dl: string, @Query('dropLng') dng: string,
    @Query('vehicleType') vt?: string,
  ) {
    return this.rides.estimateFare(parseFloat(pl), parseFloat(png), parseFloat(dl), parseFloat(dng), vt);
  }

  @Post('rides')
  request(@CurrentUser() me: AuthUser, @Body() dto: {
    pickupAddress: string; dropAddress: string;
    pickupLat: number; pickupLng: number; dropLat: number; dropLng: number;
    vehicleType?: string;
  }) {
    return this.rides.requestRide(me, dto);
  }

  @Get('rides')
  myRides(@CurrentUser() me: AuthUser) {
    return this.rides.myRides(me);
  }

  @Get('rides/:id')
  getRide(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.rides.getRide(id, me);
  }

  @Post('rides/:id/cancel')
  cancel(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('reason') reason?: string) {
    return this.rides.cancelRide(me, id, reason);
  }

  @Post('rides/:id/status')
  status(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.rides.updateRideStatus(me, id, status);
  }

  @Post('rides/:id/rate')
  rate(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
       @Body() body: { score: number; comment?: string }) {
    return this.rides.rateRide(me, id, body);
  }

  @Get('rides/:id/ratings')
  ratings(@Param('id', ParseIntPipe) id: number) {
    return this.rides.rideRatings(id);
  }

  @Get('rides/:id/track')
  track(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.rides.trackRide(me, id);
  }

  // driver
  @Post('driver/register')
  registerDriver(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.rides.registerDriver(me, dto);
  }

  @Get('driver/me')
  myDriver(@CurrentUser() me: AuthUser) {
    return this.rides.myDriverProfile(me);
  }

  @Post('driver/online')
  online(@CurrentUser() me: AuthUser, @Body() body: { online: boolean; lat?: number; lng?: number }) {
    return this.rides.setDriverOnline(me, !!body.online, body.lat, body.lng);
  }

  @Post('driver/location')
  location(@CurrentUser() me: AuthUser, @Body() body: { lat: number; lng: number }) {
    return this.rides.updateDriverLocation(me, body.lat, body.lng);
  }

  @Get('driver/nearby')
  nearby(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.rides.nearbyDrivers(parseFloat(lat), parseFloat(lng));
  }

  @Get('driver/requests')
  requests(@CurrentUser() me: AuthUser) {
    return this.rides.driverRideRequests(me);
  }

  @Get('driver/history')
  driverHistory(@CurrentUser() me: AuthUser) {
    return this.rides.driverRideHistory(me);
  }

  @Post('driver/rides/:id/accept')
  accept(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.rides.acceptRide(me, id);
  }
}
