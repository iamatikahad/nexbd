import { Module } from '@nestjs/common';
import { SpecialDaysController } from './specialdays.controller';
import { SpecialDaysService } from './specialdays.service';

@Module({
  controllers: [SpecialDaysController],
  providers: [SpecialDaysService],
})
export class SpecialDaysModule {}
