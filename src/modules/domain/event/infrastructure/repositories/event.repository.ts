import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import {
  EventRecord,
  UnsavedEventRecord,
} from '@domain/event/domain/event.record';
import { IEventRepository } from './event.repository.interface';
import { EVENT_INSERT_QUERY, EVENT_UPDATE_QUERY } from './event.queries';

@Injectable()
export class EventRepository implements IEventRepository {
  constructor(
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async save<T = Record<string, unknown>>(
    context: IContext,
    record: UnsavedEventRecord<T>,
  ): Promise<Result<EventRecord<T>, Error>> {
    context.startSection('event.repository.save');
    try {
      const saved =
        record.id === undefined
          ? await this.insert(context, record)
          : await this.update(context, { ...record, id: record.id });

      if (saved.isExceptional()) {
        return Result.fail(saved.exception);
      }

      const row = saved.value[0];
      if (!row) {
        return Result.fail(
          new AppError(`Event ${record.id ?? record.event} was not saved`),
        );
      }

      return Result.success(row);
    } finally {
      context.endSection('event.repository.save');
    }
  }

  public async findByPayload<T = Record<string, unknown>>(
    context: IContext,
    payloadId: EventRecord['payload_id'],
  ): Promise<Result<EventRecord<T>[], Error>> {
    return this.select<T>(context, 'payload_id', payloadId);
  }

  public async findByEvent<T = Record<string, unknown>>(
    context: IContext,
    event: EventRecord['event'],
  ): Promise<Result<EventRecord<T>[], Error>> {
    return this.select<T>(context, 'event', event);
  }

  public async deleteByPayload(
    context: IContext,
    payloadId: EventRecord['payload_id'],
  ): Promise<Result<number, Error>> {
    context.startSection('event.repository.delete-by-payload');
    try {
      const result = await this.database.query<{ id: number }>(
        context,
        `
          DELETE FROM events
          WHERE payload_id = $1
          RETURNING id
        `,
        [payloadId],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value.length);
    } finally {
      context.endSection('event.repository.delete-by-payload');
    }
  }

  private async insert<T>(
    context: IContext,
    record: UnsavedEventRecord<T>,
  ): Promise<Result<EventRecord<T>[], Error>> {
    return this.database.query<EventRecord<T>>(context, EVENT_INSERT_QUERY, [
      record.event,
      record.type,
      record.payload_id,
      JSON.stringify(record.data),
      record.created_at,
    ]);
  }

  private async update<T>(
    context: IContext,
    record: EventRecord<T>,
  ): Promise<Result<EventRecord<T>[], Error>> {
    const existing = await this.select<T>(context, 'id', record.id, true);
    if (existing.isExceptional()) {
      return Result.fail(existing.exception);
    }

    if (!existing.value[0]) {
      return Result.fail(new AppError(`Event ${record.id} does not exist`));
    }

    return this.database.query<EventRecord<T>>(context, EVENT_UPDATE_QUERY, [
      record.id,
      record.event,
      record.type,
      record.payload_id,
      JSON.stringify(record.data),
    ]);
  }

  private async select<T>(
    context: IContext,
    filter: 'id' | 'event' | 'payload_id',
    value: EventRecord[typeof filter],
    isForUpdate: boolean = false,
  ): Promise<Result<EventRecord<T>[], Error>> {
    context.startSection(`event.repository.select.${filter}`);

    try {
      const result = await this.database.query<EventRecord<T>>(
        context,
        `
          SELECT
            id,
            event,
            type,
            payload_id,
            data,
            created_at
          FROM events
          WHERE ${filter} = $1
          ORDER BY created_at ASC, id ASC
          ${isForUpdate ? 'FOR UPDATE' : ''}
        `,
        [value],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection(`event.repository.select.${filter}`);
    }
  }
}
