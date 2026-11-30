import { ResponseInterceptor } from './response.interceptor';
import { lastValueFrom, of } from 'rxjs';
import { CallHandler, ExecutionContext } from '@nestjs/common';

describe('ResponseInterceptor', () => {
  it('wraps data in success envelope', async () => {
    const interceptor = new ResponseInterceptor();
    const handler: CallHandler = { handle: () => of({ id: 1 }) };
    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, handler));
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: 1 });
    expect(result.timestamp).toBeTruthy();
  });

  it('returns null data for undefined', async () => {
    const interceptor = new ResponseInterceptor();
    const handler: CallHandler = { handle: () => of(undefined) };
    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, handler));
    expect(result.success).toBe(true);
    expect(result.data).toBeNull();
  });
});
