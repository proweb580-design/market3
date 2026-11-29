import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SupportBotController, SupportFormController, SupportTicketsController, SupportWebhookController } from './support.controller.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [MediaModule],
  controllers: [SupportFormController, SupportTicketsController, SupportBotController, SupportWebhookController],
  providers: [SupportService],
})
export class SupportModule {}
