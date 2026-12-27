import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  EventRecord,
  UnsavedEventRecord,
} from '@domain/event/domain/event.record';

export const IEventRepository = Symbol('IEventRepository');

export type IEventRepository = {
  save<T = Record<string, unknown>>(
    context: IContext,
    record: UnsavedEventRecord<T>,
  ): Promise<Result<EventRecord<T>, Error>>;
  findByPayload<T = Record<string, unknown>>(
    context: IContext,
    payloadId: EventRecord['payload_id'],
  ): Promise<Result<EventRecord<T>[], Error>>;
  findByEvent<T = Record<string, unknown>>(
    context: IContext,
    event: EventRecord['event'],
  ): Promise<Result<EventRecord<T>[], Error>>;
  /** Стирает события по payload_id и возвращает их количество. */
  deleteByPayload(
    context: IContext,
    payloadId: EventRecord['payload_id'],
  ): Promise<Result<number, Error>>;
};
