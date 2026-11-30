import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators';
import { OracleService } from '../../database/oracle.service';

export interface AuthUser {
  id: number;
  phone: string | null;
  email: string | null;
  username: string | null;
  displayName: string | null;
  roles: string[];
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();

    // On public routes, still populate req.user when a valid Bearer token is
    // present so handlers can offer personalized/authorized behavior
    // (e.g. media ACL). Never reject — the route decides.
    if (isPublic) {
      await this.tryAttachUser(req);
      return true;
    }

    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    await this.attachUser(req, header.slice(7));
    return true;
  }

  private async attachUser(req: Request & { user?: AuthUser }, token: string) {
    let payload: { sub: number; type?: string };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (payload.type && payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    const rows = await this.oracle.query<{ id: number; phone: string; email: string; username: string; display_name: string; status: string; roles: string }>(
      `SELECT u.id, u.phone, u.email, u.username, u.display_name, u.status,
              NVL((SELECT LISTAGG(r.code, ',') WITHIN GROUP (ORDER BY r.code)
                   FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = u.id AND ur.deleted_at IS NULL), '') AS roles
       FROM users u WHERE u.id = :id AND u.deleted_at IS NULL`,
      { id: payload.sub },
    );
    const user = rows[0];
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account not active');
    }

    req.user = {
      id: user.id,
      phone: user.phone,
      email: user.email,
      username: user.username,
      displayName: user.display_name,
      roles: user.roles ? user.roles.split(',') : [],
    };
  }

  /** Best-effort auth for public routes — silently ignores bad/missing tokens. */
  private async tryAttachUser(req: Request & { user?: AuthUser }) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;
    try {
      await this.attachUser(req, header.slice(7));
    } catch {
      req.user = undefined;
    }
  }
}
