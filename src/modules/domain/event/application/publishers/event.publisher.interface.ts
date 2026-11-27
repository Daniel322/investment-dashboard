import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { Event } from '../../domain/event.model';
import { EventRecord } from '../../domain/event.record';

export const IEventPublisher = Symbol('IEventPublisher');

export type IEventPublisher = {
  publish<T = Record<string, unknown>>(
    context: IContext,
    event: Event<T>,
  ): Promise<Result<EventRecord<T>, Error>>;
};
