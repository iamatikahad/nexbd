import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { OracleService } from '../database/oracle.service';

interface SocketUser {
  userId: number;
  socketId: string;
}

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/realtime',
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly online = new Map<number, Set<string>>(); // userId -> socketIds

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly oracle: OracleService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string) ??
        (client.handshake.headers.authorization?.replace('Bearer ', '') as string);
      if (!token) throw new Error('no token');
      const payload = await this.jwt.verifyAsync<{ sub: number; type: string }>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      if (payload.type !== 'access') throw new Error('bad type');

      (client.data as { userId?: number }).userId = payload.sub;
      const set = this.online.get(payload.sub) ?? new Set<string>();
      set.add(client.id);
      this.online.set(payload.sub, set);

      await this.oracle.execute(
        `UPDATE users SET last_seen_at = SYSDATE, is_online = 1, updated_at = SYSDATE WHERE id = :id`,
        { id: payload.sub },
      );
      this.broadcastPresence(payload.sub, true);
      this.logger.log(`User ${payload.sub} connected (${client.id})`);
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const userId = (client.data as { userId?: number }).userId;
    if (!userId) return;
    try {
      const set = this.online.get(userId);
      if (set) {
        set.delete(client.id);
        if (set.size === 0) {
          this.online.delete(userId);
          await this.oracle.execute(
            `UPDATE users SET is_online = 0, updated_at = SYSDATE WHERE id = :id`,
            { id: userId },
          );
          this.broadcastPresence(userId, false);
        }
      }
    } catch (e) {
      // Pool may already be closing during shutdown — presence is best-effort.
      this.logger.warn(`handleDisconnect cleanup failed: ${(e as Error).message}`);
    }
  }

  isOnline(userId: number): boolean {
    return (this.online.get(userId)?.size ?? 0) > 0;
  }

  /** Emit an event to all sockets of a user. */
  emitToUser(userId: number, event: string, payload: unknown) {
    const sockets = this.online.get(userId);
    if (!sockets) return;
    for (const sid of sockets) this.server.to(sid).emit(event, payload);
  }

  /** Emit to a conversation room (clients join via conversation:join). */
  emitToConversation(conversationId: number, event: string, payload: unknown, exceptSocketId?: string) {
    this.server.to(`conv:${conversationId}`).emit(event, payload, exceptSocketId);
  }

  private broadcastPresence(userId: number, online: boolean) {
    // Notify contacts/friends later; for now broadcast on a global presence channel
    this.server.emit('presence:update', { userId, online });
  }

  @SubscribeMessage('conversation:join')
  async joinConversation(@ConnectedSocket() client: Socket, @MessageBody() data: { conversationId: number }) {
    const userId = (client.data as { userId?: number }).userId;
    const convId = data?.conversationId;
    if (!userId || !convId) return;
    // Only conversation members may join the room — otherwise message:new
    // events for private chats would leak to any authenticated socket.
    if (await this.isMember(userId, convId)) client.join(`conv:${convId}`);
  }

  private async isMember(userId: number, convId: number): Promise<boolean> {
    try {
      const rows = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM conversation_members
         WHERE conversation_id = :cid AND user_id = :user_id AND deleted_at IS NULL`,
        { cid: convId, user_id: userId },
      );
      return Number(rows[0]?.c ?? 0) > 0;
    } catch (e) {
      this.logger.warn(`membership check failed: ${(e as Error).message}`);
      return false;
    }
  }

  @SubscribeMessage('conversation:leave')
  leaveConversation(@ConnectedSocket() client: Socket, @MessageBody() data: { conversationId: number }) {
    if (data?.conversationId) client.leave(`conv:${data.conversationId}`);
  }

  @SubscribeMessage('typing')
  async typing(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: number; isTyping: boolean },
  ) {
    const userId = (client.data as { userId?: number }).userId;
    if (!userId || !data?.conversationId) return;
    if (!(await this.isMember(userId, data.conversationId))) return;
    client.to(`conv:${data.conversationId}`).emit('typing', {
      conversationId: data.conversationId,
      userId,
      isTyping: !!data.isTyping,
    });
  }

  @SubscribeMessage('recording')
  async recording(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: number; isRecording: boolean },
  ) {
    const userId = (client.data as { userId?: number }).userId;
    if (!userId || !data?.conversationId) return;
    if (!(await this.isMember(userId, data.conversationId))) return;
    client.to(`conv:${data.conversationId}`).emit('recording', {
      conversationId: data.conversationId,
      userId,
      isRecording: !!data.isRecording,
    });
  }

  @SubscribeMessage('ping')
  ping(@ConnectedSocket() client: Socket) {
    client.emit('pong', { t: Date.now() });
  }
}
