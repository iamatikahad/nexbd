import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatAdvancedService } from './chat-advanced.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [ChatController],
  providers: [ChatService, ChatAdvancedService],
  exports: [ChatService, ChatAdvancedService],
})
export class ChatModule {}
