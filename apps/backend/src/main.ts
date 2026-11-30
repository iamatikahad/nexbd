import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';

async function bootstrap() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const logger = new Logger('Bootstrap');

  // Fail fast if production runs with missing or known-insecure secrets.
  if (nodeEnv === 'production') {
    const weak = /dev-|change-me|secret|password|123456/i;
    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
      const v = process.env[key] ?? '';
      if (v.length < 32 || weak.test(v)) {
        throw new Error(`${key} must be a strong random secret (>=32 chars) in production`);
      }
    }
    // OTP must go through a real SMS gateway in production — dev OTP is forbidden.
    if ((process.env.OTP_DEV_MODE ?? 'false') === 'true') {
      throw new Error('OTP_DEV_MODE must not be enabled when NODE_ENV=production');
    }
    for (const key of ['SMS_GATEWAY_URL', 'SMS_GATEWAY_API_KEY']) {
      const v = process.env[key] ?? '';
      if (!v || weak.test(v)) {
        throw new Error(`${key} is required in production for live OTP delivery`);
      }
    }
  }

  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  // gzip JSON/text responses — large win on slow mobile connections.
  app.use(compression({ threshold: 1024 }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // CORS: explicit origin allowlist (comma-separated CORS_ORIGINS).
  const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors({
    origin: (origin, cb) => {
      // Allow non-browser clients (no Origin header), allowlisted origins, and
      // any localhost/127.0.0.1 origin (dev servers, IDE previews, proxies).
      const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin ?? '');
      cb(null, !origin || origins.includes(origin) || local);
    },
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('NexBD API')
    .setDescription('NexBD Super App backend API (local development)')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`NexBD API listening on http://localhost:${port}/api`);
  logger.log(`Swagger docs at http://localhost:${port}/api/docs`);
}

bootstrap();
