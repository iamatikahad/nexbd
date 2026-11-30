import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OracleService } from '../../database/oracle.service';
import { Public } from '../../common/decorators';

@ApiTags('geo')
@Controller('geo')
export class GeoController {
  constructor(private readonly oracle: OracleService) {}

  @Public()
  @Get('districts')
  districts() {
    return this.oracle.query(
      `SELECT id, name_en AS nameEn, name_bn AS nameBn, division FROM districts ORDER BY name_en`,
    );
  }

  @Public()
  @Get('upazilas')
  upazilas(@Query('districtId') districtId?: string) {
    const did = districtId ? Number(districtId) : null;
    return this.oracle.query(
      did
        ? `SELECT id, district_id AS districtId, name_en AS nameEn, name_bn AS nameBn
           FROM upazilas WHERE district_id = :did ORDER BY name_en FETCH FIRST 500 ROWS ONLY`
        : `SELECT id, district_id AS districtId, name_en AS nameEn, name_bn AS nameBn
           FROM upazilas ORDER BY name_en FETCH FIRST 500 ROWS ONLY`,
      { did },
    );
  }
}
