import { Module } from '@nestjs/common';
import { BloodController } from './blood.controller';
import { BloodService } from './blood.service';
import { DonorsService } from './donors.service';
import { RequestsService } from './requests.service';
import { OrgsService } from './orgs.service';
import { BloodbanksService } from './bloodbanks.service';
import { HospitalsService } from './hospitals.service';
import { AmbulanceService } from './ambulance.service';
import { CertificatesService } from './certificates.service';
import { AdminService } from './admin.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { RewardsModule } from '../rewards/rewards.module';

@Module({
  imports: [NotificationsModule, RewardsModule],
  controllers: [BloodController],
  providers: [
    BloodService,
    DonorsService,
    RequestsService,
    OrgsService,
    BloodbanksService,
    HospitalsService,
    AmbulanceService,
    CertificatesService,
    AdminService,
  ],
  exports: [BloodService],
})
export class BloodModule {}
