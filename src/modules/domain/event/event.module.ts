import { Module } from '@nestjs/common';
import { EventPublisher } from '@domain/event/application/publishers/event.publisher';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { eventPublisherProvider } from '@domain/event/application/publishers/event.publisher.provider';
import { EventBus } from '@domain/event/infrastructure/bus/event-bus';
import { eventBusProvider } from '@domain/event/infrastructure/bus/event-bus.provider';
import { EventRepository } from '@domain/event/infrastructure/repositories/event.repository';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { eventRepositoryProvider } from '@domain/event/infrastructure/repositories/event.repository.provider';

@Module({
  providers: [
    EventRepository,
    eventRepositoryProvider,
    EventBus,
    eventBusProvider,
    EventPublisher,
    eventPublisherProvider,
  ],
  exports: [IEventRepository, IEventPublisher],
})
export class EventModule {}
