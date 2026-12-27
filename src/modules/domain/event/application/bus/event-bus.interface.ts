import { Event } from '@domain/event/domain/event.model';

export const IEventBus = Symbol('IEventBus');

export type IEventBus = {
  /** Передаёт in-process слушателям событие, которое уже сохранено в хранилище. */
  emit<T = Record<string, unknown>>(event: Event<T>): Promise<void>;
};
