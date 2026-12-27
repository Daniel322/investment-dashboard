import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { Event } from '@domain/event/domain/event.model';
import { EventRecord } from '@domain/event/domain/event.record';

export const IEventPublisher = Symbol('IEventPublisher');

export type IEventPublisher = {
  /**
   * Записывает событие в хранилище и после этого уведомляет in-process слушателей.
   * Возвращается сохранённая запись; сбой слушателей результат не портит.
   */
  publish<T = Record<string, unknown>>(
    context: IContext,
    event: Event<T>,
  ): Promise<Result<EventRecord<T>, Error>>;
};
