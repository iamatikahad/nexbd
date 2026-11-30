import { Module } from '@nestjs/common';
import { MiniAppsController } from './miniapps.controller';
import { MiniAppsService } from './miniapps.service';

@Module({ controllers: [MiniAppsController], providers: [MiniAppsService], exports: [MiniAppsService] })
export class MiniAppsModule {}
