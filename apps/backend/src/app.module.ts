import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { OracleModule } from './database/oracle.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { RedisService } from './infrastructure/redis/redis.service';
import { RedisThrottlerStorage } from './infrastructure/redis/redis-throttler.storage';
import { throttleConfig } from './infrastructure/throttle.config';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { MediaModule } from './modules/media/media.module';
import { FriendsModule } from './modules/friends/friends.module';
import { ChatModule } from './modules/chat/chat.module';
import { SocialModule } from './modules/social/social.module';
import { MarketplaceModule } from './modules/commerce/marketplace.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { FoodModule } from './modules/food/food.module';
import { RidesModule } from './modules/rides/rides.module';
import { BusinessModule } from './modules/business/business.module';
import { MiniAppsModule } from './modules/miniapps/miniapps.module';
import { AdminModule } from './modules/admin/admin.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { SupportModule } from './modules/support/support.module';
import { SettingsModule } from './modules/settings/settings.module';
import { GeoModule } from './modules/geo/geo.module';
import { HealthcareModule } from './modules/healthcare/healthcare.module';
import { EducationModule } from './modules/education/education.module';
import { FamilyModule } from './modules/family/family.module';
import { EmergencyModule } from './modules/emergency/emergency.module';
import { BloodModule } from './modules/blood/blood.module';
import { CommunityModule } from './modules/community/community.module';
import { RewardsModule } from './modules/rewards/rewards.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { DevplatformModule } from './modules/devplatform/devplatform.module';
import { ServicesModule } from './modules/services/services.module';
import { AiModule } from './modules/ai/ai.module';
import { EntertainmentModule } from './modules/entertainment/entertainment.module';
import { TravelModule } from './modules/travel/travel.module';
import { SpecialDaysModule } from './modules/specialdays/specialdays.module';
import { RealtimeModule } from './realtime/realtime.module';
import { ObservabilityModule } from './modules/observability/observability.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { ResponseInterceptor } from './common/response.interceptor';
import { AllExceptionsFilter } from './common/http-exception.filter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    JwtModule.register({}),
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => {
        const { limit, ttl } = throttleConfig();
        return {
          throttlers: [{ ttl, limit }],
          // Shared Redis storage when enabled; undefined keeps the default
          // in-memory storage — identical behavior to before.
          storage: redis.enabled ? new RedisThrottlerStorage(redis) : undefined,
        };
      },
    }),
    OracleModule,
    RealtimeModule,
    ObservabilityModule,
    HealthModule,
    AuthModule,
    UsersModule,
    MediaModule,
    FriendsModule,
    ChatModule,
    SocialModule,
    MarketplaceModule,
    PaymentsModule,
    FoodModule,
    RidesModule,
    BusinessModule,
    MiniAppsModule,
    AdminModule,
    NotificationsModule,
    WalletModule,
    SupportModule,
    SettingsModule,
    GeoModule,
    HealthcareModule,
    EducationModule,
    FamilyModule,
    EmergencyModule,
    BloodModule,
    CommunityModule,
    RewardsModule,
    DocumentsModule,
    DevplatformModule,
    ServicesModule,
    AiModule,
    EntertainmentModule,
    TravelModule,
    SpecialDaysModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
