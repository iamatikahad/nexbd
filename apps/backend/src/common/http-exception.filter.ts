import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const b = body as Record<string, unknown>;
        message = (b.message as string | string[]) ?? exception.message;
        code = (b.code as string) ?? this.statusToCode(status);
      }
    } else if (exception instanceof Error) {
      // Oracle / driver errors: do not leak internals to clients
      const msg = exception.message;
      if (msg.includes('ORA-')) {
        this.logger.error(`Oracle error on ${req.method} ${req.url}: ${msg}`);
        status = HttpStatus.SERVICE_UNAVAILABLE;
        message = 'Database service unavailable';
        code = 'DB_ERROR';
      } else {
        this.logger.error(`Unhandled error on ${req.method} ${req.url}: ${msg}`, exception.stack);
      }
    }

    res.status(status).json({
      success: false,
      error: { code, message, path: req.url, timestamp: new Date().toISOString() },
    });
  }

  private statusToCode(status: number): string {
    switch (status) {
      case 400: return 'BAD_REQUEST';
      case 401: return 'UNAUTHORIZED';
      case 403: return 'FORBIDDEN';
      case 404: return 'NOT_FOUND';
      case 409: return 'CONFLICT';
      case 429: return 'RATE_LIMITED';
      default: return 'ERROR';
    }
  }
}
