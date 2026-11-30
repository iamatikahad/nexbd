import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { EmergencyService } from './emergency.service';

@ApiTags('emergency')
@ApiBearerAuth()
@Controller()
export class EmergencyController {
  constructor(private readonly em: EmergencyService) {}

  @Get('emergency/contacts') myContacts(@CurrentUser() me: AuthUser) { return this.em.myContacts(me); }
  @Post('emergency/contacts') addContact(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.em.addContact(me, dto); }
  @Delete('emergency/contacts/:id') deleteContact(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.em.deleteContact(me, id); }

  @Public() @Get('emergency/blood-donors') donors(@Query('bloodGroup') bg?: string,
      @Query('districtId') did?: string, @Query('upazilaId') uid?: string) {
    return this.em.findDonors({ bloodGroup: bg, districtId: did ? +did : undefined, upazilaId: uid ? +uid : undefined });
  }
  @Get('emergency/blood-donor/me') myDonor(@CurrentUser() me: AuthUser) { return this.em.myDonorProfile(me); }
  @Put('emergency/blood-donor/me') upsertDonor(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.em.upsertDonorProfile(me, dto); }

  @Public() @Get('emergency/hospitals') hospitals(@Query('districtId') did?: string) {
    return this.em.nearbyHospitals(did ? +did : undefined);
  }
}
