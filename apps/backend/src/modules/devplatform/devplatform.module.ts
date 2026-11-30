import { Module } from '@nestjs/common';
import { DevplatformController } from './devplatform.controller';
import { DevplatformService } from './devplatform.service';

@Module({ controllers: [DevplatformController], providers: [DevplatformService], exports: [DevplatformService] })
export class DevplatformModule {}
