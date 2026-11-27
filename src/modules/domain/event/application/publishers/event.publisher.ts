import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { Event } from '@domain/event/domain/event.model';
import { EventRecord } from '@domain/event/domain/event.record';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { IEventPublisher } from './event.publisher.interface';

@Injectable()
export class EventPublisher implements IEventPublisher {
  constructor(
    @Inject(IEventRepository)
    private readonly eventRepository: IEventRepository,
  ) {}

  public async publish<T = Record<string, unknown>>(
    context: IContext,
    event: Event<T>,
  ): Promise<Result<EventRecord<T>, Error>> {
    context.startSection('event.publisher.publish');
    try {
      return await this.eventRepository.save(context, event.toRecord());
    } finally {
      context.endSection('event.publisher.publish');
    }
  }
}
