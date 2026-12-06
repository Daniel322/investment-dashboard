import { Module } from '@nestjs/common';
import { EventPublisher } from './application/publishers/event.publisher';
import { IEventPublisher } from './application/publishers/event.publisher.interface';
import { eventPublisherProvider } from './application/publishers/event.publisher.provider';
import { EventBus } from './infrastructure/bus/event-bus';
import { eventBusProvider } from './infrastructure/bus/event-bus.provider';
import { EventRepository } from './infrastructure/repositories/event.repository';
import { IEventRepository } from './infrastructure/repositories/event.repository.interface';
import { eventRepositoryProvider } from './infrastructure/repositories/event.repository.provider';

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
