import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { BloodService } from './blood.service';
import { DonorsService } from './donors.service';
import { RequestsService } from './requests.service';
import { OrgsService } from './orgs.service';
import { BloodbanksService } from './bloodbanks.service';
import { HospitalsService } from './hospitals.service';
import { AmbulanceService } from './ambulance.service';
import { CertificatesService } from './certificates.service';
import { AdminService } from './admin.service';
import {
  AddStaffDto,
  CampActionDto,
  CreateAmbulanceDto,
  CreateBloodBankDto,
  CreateCampDto,
  CreateDonationDto,
  CreateOrgDto,
  CreateRequestDto,
  CreateTripDto,
  CreateUnitDto,
  DonorAvailabilityDto,
  DonorPrivacyDto,
  DonorSearchQuery,
  IssueCertificateDto,
  RespondDto,
  AssignDonorDto,
  TripStatusDto,
  UnitActionDto,
  UpdateCampDto,
  UpdateOrgDto,
  UpdateRequestDto,
  UpsertDonorDto,
  VerifyRejectDto,
} from './blood.dto';

@ApiTags('blood')
@ApiBearerAuth()
@Controller('blood')
export class BloodController {
  constructor(
    private readonly blood: BloodService,
    private readonly donors: DonorsService,
    private readonly requests: RequestsService,
    private readonly orgs: OrgsService,
    private readonly banks: BloodbanksService,
    private readonly hospitals: HospitalsService,
    private readonly ambulance: AmbulanceService,
    private readonly certs: CertificatesService,
    private readonly admin: AdminService,
  ) {}

  // ---------- dashboard ----------
  @Get('dashboard') dashboard(@CurrentUser() me: AuthUser) { return this.blood.dashboard(me); }

  // ---------- donors ----------
  @Get('donors/me') myDonor(@CurrentUser() me: AuthUser) { return this.blood.myDonor(me); }
  @Put('donors/me') upsertDonor(@CurrentUser() me: AuthUser, @Body() dto: UpsertDonorDto) { return this.donors.upsert(me, dto); }
  @Patch('donors/me/availability') setAvailability(@CurrentUser() me: AuthUser, @Body() dto: DonorAvailabilityDto) { return this.donors.setAvailability(me, dto); }
  @Patch('donors/me/privacy') setPrivacy(@CurrentUser() me: AuthUser, @Body() dto: DonorPrivacyDto) { return this.donors.setPrivacy(me, dto); }
  @Post('donors/me/deactivate') deactivate(@CurrentUser() me: AuthUser) { return this.donors.deactivate(me, true); }
  @Post('donors/me/reactivate') reactivate(@CurrentUser() me: AuthUser) { return this.donors.deactivate(me, false); }
  @Get('donors/search') search(@CurrentUser() me: AuthUser, @Query() q: DonorSearchQuery) { return this.donors.search(q); }
  @Get('donors/recommend') recommend(@CurrentUser() me: AuthUser, @Query() q: any) {
    return this.donors.recommend(me, {
      bloodGroup: q.bloodGroup, districtId: q.districtId ? +q.districtId : undefined,
      upazilaId: q.upazilaId ? +q.upazilaId : undefined,
      lat: q.lat ? +q.lat : undefined, lng: q.lng ? +q.lng : undefined,
      limit: q.limit ? +q.limit : undefined,
    });
  }
  @Get('donors/me/history') myHistory(@CurrentUser() me: AuthUser) { return this.donors.history(me); }
  @Get('donors/:id/history') donorHistory(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.donors.history(me, id); }
  @Get('donors/me/card') myCard(@CurrentUser() me: AuthUser) { return this.donors.card(me); }
  @Public() @Get('donors/verify/:code') verifyCard(@Param('code') code: string) { return this.donors.verifyCard(code); }
  @Get('donors/:id') donorDetail(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.donors.detail(me, id); }

  // ---------- requests ----------
  @Post('requests') createRequest(@CurrentUser() me: AuthUser, @Body() dto: CreateRequestDto) { return this.requests.create(me, dto); }
  @Get('requests') listRequests(@CurrentUser() me: AuthUser, @Query() q: any) {
    return this.requests.list(me, {
      status: q.status, scope: q.scope,
      page: q.page ? +q.page : undefined, limit: q.limit ? +q.limit : undefined,
    });
  }
  @Get('requests/eligible') eligible(@CurrentUser() me: AuthUser) { return this.requests.eligible(me); }
  @Get('requests/:id') getRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.requests.get(me, id); }
  @Patch('requests/:id') updateRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRequestDto) { return this.requests.update(me, id, dto); }
  @Post('requests/:id/cancel') cancelRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.requests.cancel(me, id); }
  @Post('requests/:id/approve') approveRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.requests.moderate(me, id, 'approve', dto?.notes); }
  @Post('requests/:id/reject') rejectRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.requests.moderate(me, id, 'reject', dto?.notes); }
  @Post('requests/:id/verify') verifyRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.requests.moderate(me, id, 'verify', dto?.notes); }
  @Post('requests/:id/report') reportRequest(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { reason?: string }) { return this.requests.report(me, id, body?.reason ?? ''); }
  @Post('requests/:id/assign') assignDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: AssignDonorDto) { return this.requests.assignDonor(me, id, dto); }
  @Delete('requests/:id/assign/:donorId') unassignDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('donorId', ParseIntPipe) donorId: number) { return this.requests.unassignDonor(me, id, donorId); }
  @Post('requests/:id/respond') respond(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: RespondDto) { return this.requests.respond(me, id, dto); }
  @Post('donations') recordDonation(@CurrentUser() me: AuthUser, @Body() dto: CreateDonationDto) { return this.requests.recordDonation(me, dto); }
  @Post('donations/:id/verify') verifyDonation(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.requests.verifyDonation(me, id, 'verify', dto?.notes); }
  @Post('donations/:id/reject') rejectDonation(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.requests.verifyDonation(me, id, 'reject', dto?.notes); }

  // ---------- organizations ----------
  @Post('orgs') createOrg(@CurrentUser() me: AuthUser, @Body() dto: CreateOrgDto) { return this.orgs.createOrg(me, dto); }
  @Get('orgs') listOrgs(@Query() q: any) {
    return this.orgs.listOrgs({ status: q.status, districtId: q.districtId ? +q.districtId : undefined, page: q.page ? +q.page : undefined, limit: q.limit ? +q.limit : undefined });
  }
  @Get('orgs/mine') myOrgs(@CurrentUser() me: AuthUser) { return this.orgs.myOrgs(me); }
  @Get('orgs/:id') getOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.getOrg(me, id); }
  @Patch('orgs/:id') updateOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrgDto) { return this.orgs.updateOrg(me, id, dto); }
  @Post('orgs/:id/join') joinOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.joinOrg(me, id); }
  @Post('orgs/:id/verify') verifyOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.moderateOrg(me, id, 'verify'); }
  @Post('orgs/:id/reject') rejectOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.moderateOrg(me, id, 'reject'); }
  @Post('orgs/:id/suspend') suspendOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.moderateOrg(me, id, 'suspend'); }
  @Post('orgs/:id/restore') restoreOrg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.moderateOrg(me, id, 'restore'); }
  @Post('orgs/:id/members/:memberId/approve') approveMember(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('memberId', ParseIntPipe) memberId: number) { return this.orgs.moderateMember(me, id, memberId, 'approve'); }
  @Post('orgs/:id/members/:memberId/reject') rejectMember(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('memberId', ParseIntPipe) memberId: number) { return this.orgs.moderateMember(me, id, memberId, 'reject'); }
  @Delete('orgs/:id/members/:memberId') removeMember(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('memberId', ParseIntPipe) memberId: number) { return this.orgs.moderateMember(me, id, memberId, 'remove'); }

  // ---------- camps ----------
  @Post('camps') createCamp(@CurrentUser() me: AuthUser, @Body() dto: CreateCampDto) { return this.orgs.createCamp(me, dto); }
  @Get('camps') listCamps(@Query() q: any) {
    return this.orgs.listCamps({ status: q.status, districtId: q.districtId ? +q.districtId : undefined, upcoming: q.upcoming === '1' || q.upcoming === 'true', page: q.page ? +q.page : undefined, limit: q.limit ? +q.limit : undefined });
  }
  @Get('camps/:id') getCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.getCamp(me, id); }
  @Patch('camps/:id') updateCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCampDto) { return this.orgs.updateCamp(me, id, dto); }
  @Post('camps/:id/submit') submitCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: CampActionDto) { return this.orgs.campAction(me, id, 'submit'); }
  @Post('camps/:id/approve') approveCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.campAction(me, id, 'approve'); }
  @Post('camps/:id/reject') rejectCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.campAction(me, id, 'reject'); }
  @Post('camps/:id/publish') publishCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.campAction(me, id, 'publish'); }
  @Post('camps/:id/cancel') cancelCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.campAction(me, id, 'cancel'); }
  @Post('camps/:id/complete') completeCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.campAction(me, id, 'complete'); }
  @Post('camps/:id/register') registerCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.registerCamp(me, id); }
  @Post('camps/:id/cancel-registration') cancelCampReg(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.orgs.cancelRegistration(me, id); }
  @Post('camps/:id/checkin/:regId') checkInCamp(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('regId', ParseIntPipe) regId: number) { return this.orgs.checkInCamp(me, id, regId); }

  // ---------- hospitals ----------
  @Get('hospitals/mine') myHospitals(@CurrentUser() me: AuthUser) { return this.hospitals.myHospitals(me); }
  @Post('hospitals/:id/staff') addHospitalStaff(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: AddStaffDto) { return this.hospitals.addStaff(me, id, dto); }
  @Get('hospitals/:id/requests') hospitalRequests(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Query() q: any) {
    return this.hospitals.hospitalRequests(me, id, { status: q.status, page: q.page ? +q.page : undefined, limit: q.limit ? +q.limit : undefined });
  }
  @Get('hospitals/:id/dashboard') hospitalDashboard(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.hospitals.hospitalDashboard(me, id); }

  // ---------- blood banks ----------
  @Post('bloodbanks') createBank(@CurrentUser() me: AuthUser, @Body() dto: CreateBloodBankDto) { return this.banks.createBank(me, dto); }
  @Get('bloodbanks') listBanks(@Query() q: any) { return this.banks.listBanks({ status: q.status, districtId: q.districtId ? +q.districtId : undefined }); }
  @Get('bloodbanks/mine') myBanks(@CurrentUser() me: AuthUser) { return this.banks.myBanks(me); }
  @Get('bloodbanks/:id') getBank(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.getBank(me, id); }
  @Post('bloodbanks/:id/verify') verifyBank(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.moderateBank(me, id, 'verify'); }
  @Post('bloodbanks/:id/reject') rejectBank(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.moderateBank(me, id, 'reject'); }
  @Post('bloodbanks/:id/suspend') suspendBank(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.moderateBank(me, id, 'suspend'); }
  @Post('bloodbanks/:id/staff') addBankStaff(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: AddStaffDto) { return this.banks.addBankStaff(me, id, dto); }
  @Delete('bloodbanks/:id/staff/:staffId') removeBankStaff(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('staffId', ParseIntPipe) staffId: number) { return this.banks.removeBankStaff(me, id, staffId); }
  @Post('bloodbanks/:id/units') receiveUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: CreateUnitDto) { return this.banks.receiveUnit(me, id, dto); }
  @Get('bloodbanks/:id/units') bankUnits(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Query() q: any) {
    return this.banks.listUnits(id, { status: q.status, bloodGroup: q.bloodGroup, expiringWithinDays: q.expiringWithinDays ? +q.expiringWithinDays : undefined });
  }
  @Post('units/:id/screen') screenUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UnitActionDto) { return this.banks.screenUnit(me, id, dto); }
  @Post('units/:id/issue') issueUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { notes?: string }) { return this.banks.unitAction(me, id, 'issue', body?.notes); }
  @Post('units/:id/reserve') reserveUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { notes?: string }) { return this.banks.unitAction(me, id, 'reserve', body?.notes); }
  @Post('units/:id/release') releaseUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { notes?: string }) { return this.banks.unitAction(me, id, 'release', body?.notes); }
  @Post('units/:id/expire') expireUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { notes?: string }) { return this.banks.unitAction(me, id, 'expire', body?.notes); }
  @Post('units/:id/recall') recallUnit(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: { notes?: string }) { return this.banks.unitAction(me, id, 'recall', body?.notes); }
  @Get('bloodbanks/:id/transactions') bankTxns(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.inventoryTxns(id); }
  @Get('bloodbanks/:id/report') bankReport(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.banks.stockReport(id); }
  @Get('units/expiring') expiringUnits(@CurrentUser() me: AuthUser, @Query('days') days?: string) { return this.banks.expiring(me, days ? +days : 7); }

  // ---------- ambulance ----------
  @Post('ambulance') registerAmbulance(@CurrentUser() me: AuthUser, @Body() dto: CreateAmbulanceDto) { return this.ambulance.register(me, dto); }
  @Get('ambulance/mine') myAmbulances(@CurrentUser() me: AuthUser) { return this.ambulance.myAmbulances(me); }
  @Get('ambulance') listAmbulances() { return this.ambulance.listAmbulances(); }
  @Post('ambulance/trips') createTrip(@CurrentUser() me: AuthUser, @Body() dto: CreateTripDto) { return this.ambulance.createTrip(me, dto); }
  @Patch('ambulance/trips/:id') tripStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: TripStatusDto) { return this.ambulance.tripStatus(me, id, dto); }
  @Get('ambulance/trips') trips(@CurrentUser() me: AuthUser, @Query('ambulanceId') ambulanceId?: string) { return this.ambulance.trips(me, ambulanceId ? +ambulanceId : undefined); }

  // ---------- certificates ----------
  @Post('certificates') issueCertificate(@CurrentUser() me: AuthUser, @Body() dto: IssueCertificateDto) { return this.certs.issue(me, dto); }
  @Get('certificates/mine') myCertificates(@CurrentUser() me: AuthUser) { return this.certs.myCertificates(me); }
  @Post('certificates/:id/revoke') revokeCertificate(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.certs.revoke(me, id); }
  @Public() @Get('certificates/verify/:code') verifyCertificate(@Param('code') code: string) { return this.certs.verify(code); }

  // ---------- admin ----------
  @Get('admin/stats') adminStats(@CurrentUser() me: AuthUser) { return this.admin.stats(me); }
  @Get('admin/donors') adminDonors(@CurrentUser() me: AuthUser, @Query() q: any) { return this.admin.donorQueue(me, { status: q.status, page: q.page ? +q.page : undefined, limit: q.limit ? +q.limit : undefined }); }
  @Post('admin/donors/:id/verify') adminVerifyDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.admin.moderateDonor(me, id, 'verify', dto); }
  @Post('admin/donors/:id/reject') adminRejectDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.admin.moderateDonor(me, id, 'reject', dto); }
  @Post('admin/donors/:id/suspend') adminSuspendDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.admin.moderateDonor(me, id, 'suspend', dto); }
  @Post('admin/donors/:id/restore') adminRestoreDonor(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: VerifyRejectDto) { return this.admin.moderateDonor(me, id, 'restore', dto); }
  @Get('admin/donations') adminDonations(@CurrentUser() me: AuthUser, @Query() q: any) { return this.admin.donationQueue(me, { status: q.status }); }
  @Get('admin/requests') adminRequests(@CurrentUser() me: AuthUser, @Query() q: any) { return this.admin.requestQueue(me, { status: q.status }); }
  @Get('admin/audit') adminAudit(@CurrentUser() me: AuthUser, @Query() q: any) { return this.admin.auditLogs(me, { entity: q.entity, entityId: q.entityId ? +q.entityId : undefined, limit: q.limit ? +q.limit : undefined }); }
  @Get('admin/reports/donations') adminReport(@CurrentUser() me: AuthUser, @Query() q: any) { return this.admin.donationsReport(me, { from: q.from, to: q.to, bloodGroup: q.bloodGroup }); }
}
