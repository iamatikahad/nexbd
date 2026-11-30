import { JwtAuthGuard } from './jwt-auth.guard';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { OracleService } from '../../database/oracle.service';
import { ExecutionContext } from '@nestjs/common';

function ctxWith(headers: Record<string, string>, handlerMeta?: Record<string, unknown>, classMeta?: Record<string, unknown>) {
  const req: any = { headers };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(false),
  } as unknown as Reflector;
  return { ctx, req, reflector };
}

function makeGuard(opts: { payload?: any; userRows?: any[]; publicRoute?: boolean }) {
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue(opts.payload ?? { sub: 1, type: 'access' }),
  } as unknown as JwtService;
  const config = { getOrThrow: jest.fn().mockReturnValue('test-secret') } as unknown as ConfigService;
  const oracle = { query: jest.fn().mockResolvedValue(opts.userRows ?? [{ id: 1, phone: '017', email: null, username: 'u', display_name: 'U', status: 'ACTIVE', roles: 'USER' }]) } as unknown as OracleService;
  const guard = new JwtAuthGuard(jwt, { getAllAndOverride: jest.fn().mockReturnValue(opts.publicRoute ?? false) } as unknown as Reflector, oracle, config);
  return { guard, jwt, oracle };
}

describe('JwtAuthGuard', () => {
  it('allows public routes without a token', async () => {
    const { guard, jwt } = makeGuard({ publicRoute: true });
    const { ctx } = ctxWith({});
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects missing Authorization header', async () => {
    const { guard } = makeGuard({});
    const { ctx } = ctxWith({});
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects malformed header', async () => {
    const { guard } = makeGuard({});
    const { ctx } = ctxWith({ authorization: 'Basic abc' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects invalid/expired token', async () => {
    const jwt = { verifyAsync: jest.fn().mockRejectedValue(new Error('expired')) } as unknown as JwtService;
    const config = { getOrThrow: jest.fn().mockReturnValue('s') } as unknown as ConfigService;
    const oracle = { query: jest.fn() } as unknown as OracleService;
    const guard = new JwtAuthGuard(jwt, { getAllAndOverride: jest.fn().mockReturnValue(false) } as unknown as Reflector, oracle, config);
    const { ctx } = ctxWith({ authorization: 'Bearer bad' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects non-access token types (e.g. refresh)', async () => {
    const { guard } = makeGuard({ payload: { sub: 1, type: 'refresh' } });
    const { ctx } = ctxWith({ authorization: 'Bearer tok' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects inactive/deleted users', async () => {
    const { guard } = makeGuard({ userRows: [] });
    const { ctx } = ctxWith({ authorization: 'Bearer tok' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    const { guard: g2 } = makeGuard({ userRows: [{ id: 1, status: 'SUSPENDED', roles: '' }] });
    const { ctx: c2 } = ctxWith({ authorization: 'Bearer tok' });
    await expect(g2.canActivate(c2)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches user with parsed roles on success', async () => {
    const { guard } = makeGuard({ userRows: [{ id: 5, phone: '017', email: null, username: 'atik', display_name: 'Atik', status: 'ACTIVE', roles: 'USER,SUPER_ADMIN' }] });
    const { ctx, req } = ctxWith({ authorization: 'Bearer tok' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user.id).toBe(5);
    expect(req.user.roles).toEqual(['USER', 'SUPER_ADMIN']);
    expect(req.user.displayName).toBe('Atik');
  });
});
