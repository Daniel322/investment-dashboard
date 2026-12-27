import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import {
  EventRecord,
  UnsavedEventRecord,
} from '@domain/event/domain/event.record';
import { EventRepository } from './event.repository';

describe('EventRepository', () => {
  let context: IContext;
  let startSection: jest.MockedFunction<IContext['startSection']>;
  let endSection: jest.MockedFunction<IContext['endSection']>;
  let query: jest.MockedFunction<IDatabaseConnection['query']>;
  let repository: EventRepository;

  beforeEach(() => {
    startSection = jest.fn().mockReturnValue(Result.success());
    endSection = jest.fn().mockReturnValue(Result.success());
    context = createContext(startSection, endSection);
    query = jest.fn();
    repository = new EventRepository({
      query,
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
    });
  });

  describe('save', () => {
    it('inserts an event without id and returns the stored row', async () => {
      const record = createUnsavedRecord();
      const stored = createRecord();
      query.mockResolvedValue(Result.success([stored]));

      const result = await repository.save(context, record);

      expect(query).toHaveBeenCalledTimes(1);
      expect(calledSql(query)).toContain('INSERT INTO events');
      expect(calledSql(query)).not.toMatch(/\(\s*id,/);
      expect(returningColumns(calledSql(query))).toEqual(eventColumns);
      expect(calledParams(query)).toEqual([
        record.event,
        record.type,
        record.payload_id,
        JSON.stringify(record.data),
        record.created_at,
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(stored);
    });

    it('locks the existing row and updates an event with id', async () => {
      const record = createRecord({ data: { price: 200 } });
      query
        .mockResolvedValueOnce(Result.success([createRecord()]))
        .mockResolvedValueOnce(Result.success([record]));

      const result = await repository.save(context, record);

      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(calledSql(query).indexOf('FOR UPDATE')).toBeGreaterThan(
        calledSql(query).indexOf('ORDER BY'),
      );
      expect(calledParams(query)).toEqual([record.id]);
      expect(calledSql(query, 1)).toContain('UPDATE events');
      expect(calledSql(query, 1)).not.toContain('created_at =');
      expect(returningColumns(calledSql(query, 1))).toEqual(eventColumns);
      expect(calledParams(query, 1)).toEqual([
        record.id,
        record.event,
        record.type,
        record.payload_id,
        JSON.stringify(record.data),
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an error when the event to update does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.save(context, createRecord());

      expect(query).toHaveBeenCalledTimes(1);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toEqual(new AppError('Event 1 does not exist'));
    });

    it('returns the database error when the row cannot be locked', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.save(context, createRecord());

      expect(query).toHaveBeenCalledTimes(1);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });

    it('returns the database error when the row cannot be written', async () => {
      const error = new Error('insert failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.save(context, createUnsavedRecord());

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });

    it('returns an error when the database stores nothing', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.save(context, createUnsavedRecord());

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toEqual(
        new Error('Event asset.created was not saved'),
      );
    });

    it('opens and closes the save section', async () => {
      query.mockResolvedValue(Result.fail(new Error('insert failed')));

      await repository.save(context, createUnsavedRecord());

      expect(startSection).toHaveBeenCalledWith('event.repository.save');
      expect(endSection).toHaveBeenCalledWith('event.repository.save');
    });
  });

  describe('deleteByPayload', () => {
    it('deletes every event of the payload and returns their count', async () => {
      query.mockResolvedValue(Result.success([{ id: 1 }, { id: 2 }]));

      const result = await repository.deleteByPayload(context, 'asset-1');

      expect(calledSql(query)).toContain('DELETE FROM events');
      expect(calledSql(query)).toContain('WHERE payload_id = $1');
      expect(calledParams(query)).toEqual(['asset-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBe(2);
    });

    it('returns zero when the payload has no events', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.deleteByPayload(context, 'asset-1');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBe(0);
    });

    it('returns the database error', async () => {
      const error = new Error('delete failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.deleteByPayload(context, 'asset-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('findByPayload', () => {
    it('returns every event of that payload in chronological order', async () => {
      const records = [createRecord(), createRecord({ id: 2 })];
      query.mockResolvedValue(Result.success(records));

      const result = await repository.findByPayload(context, 'asset-1');

      expect(calledSql(query)).toContain('WHERE payload_id = $1');
      expect(calledSql(query)).toContain('ORDER BY created_at ASC, id ASC');
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual(['asset-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(records);
    });

    it('returns an empty list when the payload has no events', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findByPayload(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([]);
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findByPayload(context, 'asset-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('findByEvent', () => {
    it('returns every event with that name in chronological order', async () => {
      const records = [
        createRecord(),
        createRecord({ id: 2, payload_id: 'asset-2' }),
      ];
      query.mockResolvedValue(Result.success(records));

      const result = await repository.findByEvent(context, 'asset.created');

      expect(calledSql(query)).toContain('WHERE event = $1');
      expect(calledSql(query)).toContain('ORDER BY created_at ASC, id ASC');
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual(['asset.created']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(records);
    });

    it('returns an empty list when nothing matches', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findByEvent(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([]);
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findByEvent(context, 'asset.created');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });
});

const eventColumns = [
  'id',
  'event',
  'type',
  'payload_id',
  'data',
  'created_at',
];

function returningColumns(sql: string): string[] {
  const [, returning = ''] = sql.split('RETURNING');
  return returning.split(',').map((column) => column.trim());
}

function createContext(
  startSection: IContext['startSection'],
  endSection: IContext['endSection'],
): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection,
    endSection,
  };
}

function calledSql(
  mock: jest.MockedFunction<IDatabaseConnection['query']>,
  index = 0,
): string {
  const sql = mock.mock.calls[index]?.[1];
  if (typeof sql !== 'string') {
    throw new Error(`Expected SQL at call ${index}`);
  }

  return sql;
}

function calledParams(
  mock: jest.MockedFunction<IDatabaseConnection['query']>,
  index = 0,
): unknown[] | undefined {
  return mock.mock.calls[index]?.[2];
}

function createUnsavedRecord(
  overrides: Partial<UnsavedEventRecord> = {},
): UnsavedEventRecord {
  return {
    event: 'asset.created',
    type: 'asset',
    payload_id: 'asset-1',
    data: { price: 100 },
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}

function createRecord(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 1,
    event: 'asset.created',
    type: 'asset',
    payload_id: 'asset-1',
    data: { price: 100 },
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}
