import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  handleConnection() {
    this.logger.log('Client connected to realtime gateway');
    this.server?.emit('status', { connected: true, source: 'iship-support-api' });
  }

  emitTicketCreated(ticket: unknown) {
    this.server?.emit('ticket.created', ticket);
  }

  emitTicketUpdated(ticket: unknown) {
    this.server?.emit('ticket.updated', ticket);
  }

  emitTicketAssigned(ticket: unknown) {
    this.server?.emit('ticket.assigned', ticket);
  }

  emitTicketMessageCreated(ticket: unknown, message: unknown) {
    this.server?.emit('ticket.message.created', { ticket, message });
  }

  emitTicketPreview(payload: Record<string, unknown>) {
    this.server?.emit('ticket:update', payload);
  }

  emitWhatsappMessageReceived(payload: unknown) {
    this.server?.emit('whatsapp.message.received', payload);
  }

  emitWhatsappStatus(payload: unknown) {
    this.server?.emit('whatsapp.status.changed', payload);
  }
}
