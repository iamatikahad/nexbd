import { Controller, Post, Body, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { Request } from 'express';
import { Logger } from '@nestjs/common';
import { Public } from '../../common/decorators';

interface ClientErrorDto {
  message?: string;
  stack?: string;
  componentStack?: string;
  url?: string;
  userAgent?: string;
  requestId?: string;
  kind?: string; // 'error' | 'unhandledrejection' | 'api'
  status?: number;
  apiPath?: string;
}

/**
 * Receives sanitized client-side error reports. No auth required (errors can
 * happen on public pages), heavily rate-limited by the global throttler.
 * Never trust client payloads — everything is truncated and logged only.
 */
@Controller('client-errors')
@Public()
export class ObservabilityController {
  private readonly logger = new Logger('ClientError');

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  report(@Body() dto: ClientErrorDto, @Req() req: Request) {
    const clip = (s: unknown, n: number) =>
      typeof s === 'string' ? s.slice(0, n) : undefined;
    this.logger.warn('client-error', {
      kind: clip(dto?.kind, 40) ?? 'error',
      message: clip(dto?.message, 500),
      url: clip(dto?.url, 300),
      apiPath: clip(dto?.apiPath, 200),
      status: typeof dto?.status === 'number' ? dto.status : undefined,
      requestId: clip(dto?.requestId, 64),
      userAgent: clip(req.headers['user-agent'], 200),
      ip: req.ip,
      stack: clip(dto?.stack, 2000),
      componentStack: clip(dto?.componentStack, 2000),
    });
  }
}
