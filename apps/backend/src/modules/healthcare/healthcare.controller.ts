import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { HealthcareService } from './healthcare.service';

@ApiTags('healthcare')
@ApiBearerAuth()
@Controller()
export class HealthcareController {
  constructor(private readonly hc: HealthcareService) {}

  // directory — public browse
  @Public() @Get('health/doctors')
  doctors(@Query('specialty') specialty?: string,
          @Query('districtId') districtId?: string,
          @Query('upazilaId') upazilaId?: string) {
    return this.hc.listDoctors({
      specialty, districtId: districtId ? +districtId : undefined,
      upazilaId: upazilaId ? +upazilaId : undefined,
    });
  }
  @Public() @Get('health/doctors/:id')
  doctor(@Param('id', ParseIntPipe) id: number) { return this.hc.getDoctor(id); }
  @Public() @Get('health/hospitals')
  hospitals(@Query('districtId') districtId?: string, @Query('emergency') emergency?: string) {
    return this.hc.listHospitals({ districtId: districtId ? +districtId : undefined, emergency: emergency === '1' || emergency === 'true' });
  }
  @Public() @Get('health/diagnostics')
  diagnostics(@Query('districtId') districtId?: string) {
    return this.hc.listDiagnostics({ districtId: districtId ? +districtId : undefined });
  }

  // doctor self-service
  @Get('health/doctor/me') myDoctor(@CurrentUser() me: AuthUser) { return this.hc.myDoctorProfile(me); }
  @Put('health/doctor/me') upsertDoctor(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.hc.upsertDoctorProfile(me, dto); }
  @Post('health/doctors/:id/status') setDoctorStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.hc.setDoctorStatus(me, id, status);
  }
  @Get('health/doctor/appointments') doctorAppointments(@CurrentUser() me: AuthUser) { return this.hc.doctorAppointments(me); }

  // appointments
  @Post('health/appointments') book(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.hc.bookAppointment(me, dto); }
  @Get('health/appointments') myAppointments(@CurrentUser() me: AuthUser) { return this.hc.myAppointments(me); }
  @Put('health/appointments/:id') updateAppointment(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.hc.updateAppointment(me, id, dto);
  }

  // records + prescriptions + consents
  @Get('health/records') myRecords(@CurrentUser() me: AuthUser) { return this.hc.myRecords(me); }
  @Post('health/records') addRecord(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.hc.addRecord(me, dto); }
  @Delete('health/records/:id') deleteRecord(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.hc.deleteRecord(me, id); }
  @Get('health/prescriptions') myPrescriptions(@CurrentUser() me: AuthUser) { return this.hc.myPrescriptions(me); }
  @Post('health/prescriptions') issuePrescription(@CurrentUser() me: AuthUser, @Body() dto: any) { return this.hc.issuePrescription(me, dto); }
  @Get('health/consents') myConsents(@CurrentUser() me: AuthUser) { return this.hc.myConsents(me); }
  @Put('health/consents/:scope') setConsent(@CurrentUser() me: AuthUser, @Param('scope') scope: string, @Body('granted') granted: boolean | string) {
    return this.hc.setConsent(me, scope, granted === true || granted === 'true');
  }
}
