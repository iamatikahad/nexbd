import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { OracleService } from '../../database/oracle.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly oracle: OracleService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  async check() {
    const [db, redis] = await Promise.all([
      this.oracle.healthCheck(),
      this.redis.healthCheckEnabled ? this.redis.healthCheck() : Promise.resolve({ status: 'disabled' as const }),
    ]);
    // Redis outage degrades but does not fail health — throttler has an
    // explicit failure policy and Oracle remains source of truth.
    const degraded = !db.ok || redis.status === 'disconnected';
    return {
      status: degraded ? 'degraded' : 'ok',
      service: 'nexbd-api',
      version: '0.1.0',
      database: db,
      redis,
      timestamp: new Date().toISOString(),
    };
  }
}
