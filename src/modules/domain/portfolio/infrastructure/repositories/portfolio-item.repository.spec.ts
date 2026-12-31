import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioItemRepository } from './portfolio-item.repository';

describe('PortfolioItemRepository', () => {
  const context = createContext();
  let query: jest.MockedFunction<IDatabaseConnection['query']>;
  let repository: PortfolioItemRepository;

  beforeEach(() => {
    query = jest.fn();
    repository = new PortfolioItemRepository({
      query,
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
    });
  });

  describe('save', () => {
    it('inserts an item when the locked row does not exist', async () => {
      const record = createRecord();
      const stored = createRecord({
        updated_at: new Date('2024-07-01T00:00:00.000Z'),
      });
      query
        .mockResolvedValueOnce(Result.success([]))
        .mockResolvedValueOnce(Result.success([stored]));

      const result = await repository.save(context, record);

      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(calledSql(query)).toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual([record.id]);
      expect(calledSql(query, 1)).toContain('INSERT INTO portfolio_items');
      expect(returningColumns(calledSql(query, 1))).toEqual(itemColumns);
      expect(calledParams(query, 1)).toEqual([
        record.id,
        record.portfolio_id,
        record.asset_id,
        record.quantity,
        record.created_at,
        record.updated_at,
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(stored);
    });

    it('locks the existing row and updates it without created_at', async () => {
      const record = createRecord({ quantity: '2' });
      const stored = createRecord({
        quantity: '2',
        created_at: new Date('2024-01-01T00:00:00.000Z'),
        updated_at: new Date('2024-07-01T00:00:00.000Z'),
      });
      query
        .mockResolvedValueOnce(Result.success([createRecord()]))
        .mockResolvedValueOnce(Result.success([stored]));

      const result = await repository.save(context, record);

      expect(calledSql(query)).toContain('FOR UPDATE');
      expect(calledSql(query, 1)).toContain('UPDATE portfolio_items');
      expect(calledSql(query, 1)).toContain('quantity = $4');
      expect(calledSql(query, 1)).not.toContain('created_at =');
      expect(returningColumns(calledSql(query, 1))).toEqual(itemColumns);
      expect(calledParams(query, 1)).toEqual([
        record.id,
        record.portfolio_id,
        record.asset_id,
        record.quantity,
        record.updated_at,
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(stored);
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
      query
        .mockResolvedValueOnce(Result.success([]))
        .mockResolvedValueOnce(Result.fail(error));

      const result = await repository.save(context, createRecord());

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });

    it('returns an error when the database stores nothing', async () => {
      query
        .mockResolvedValueOnce(Result.success([]))
        .mockResolvedValueOnce(Result.success([]));

      const result = await repository.save(context, createRecord());

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toEqual(
        new AppError('Portfolio item item-1 was not saved'),
      );
    });
  });

  describe('findById', () => {
    it('returns the record', async () => {
      const record = createRecord();
      query.mockResolvedValue(Result.success([record]));

      const result = await repository.findById(context, 'item-1');

      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual(['item-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an empty result when the item does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findById(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findById(context, 'item-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('findByIdForUpdate', () => {
    it('locks and returns the record', async () => {
      const record = createRecord();
      query.mockResolvedValue(Result.success([record]));

      const result = await repository.findByIdForUpdate(context, 'item-1');

      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(calledSql(query).indexOf('FOR UPDATE')).toBeGreaterThan(
        calledSql(query).indexOf('WHERE'),
      );
      expect(calledParams(query)).toEqual(['item-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an empty result when the item does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findByIdForUpdate(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findByIdForUpdate(context, 'item-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('findByPortfolio', () => {
    it('returns the items of the portfolio ordered by creation', async () => {
      const records = [
        createRecord({ id: 'item-1', created_at: at(1) }),
        createRecord({ id: 'item-2', created_at: at(2) }),
      ];
      query.mockResolvedValue(Result.success(records));

      const result = await repository.findByPortfolio(context, 'portfolio-1');

      expect(calledSql(query)).toContain('WHERE portfolio_id = $1');
      expect(calledSql(query)).toContain('ORDER BY created_at ASC, id ASC');
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual(['portfolio-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(records);
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findByPortfolio(context, 'portfolio-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('list', () => {
    it('returns every item ordered by portfolio and creation', async () => {
      const records = [
        createRecord({ id: 'item-1', created_at: at(1) }),
        createRecord({ id: 'item-2', created_at: at(2) }),
      ];
      query.mockResolvedValue(Result.success(records));

      const result = await repository.list(context);

      expect(calledSql(query)).toContain(
        'ORDER BY portfolio_id ASC, created_at ASC, id ASC',
      );
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual([]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(records);
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.list(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('deleteById', () => {
    it('deletes the row and returns it', async () => {
      const record = createRecord();
      query.mockResolvedValue(Result.success([record]));

      const result = await repository.deleteById(context, 'item-1');

      expect(calledSql(query)).toContain('DELETE FROM portfolio_items');
      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(returningColumns(calledSql(query))).toEqual(itemColumns);
      expect(calledParams(query)).toEqual(['item-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an empty result when the item does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.deleteById(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('returns the database error', async () => {
      const error = new Error('delete failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.deleteById(context, 'item-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });
});

const itemColumns = [
  'id',
  'portfolio_id',
  'asset_id',
  'quantity',
  'created_at',
  'updated_at',
];

function returningColumns(sql: string): string[] {
  const [, returning = ''] = sql.split('RETURNING');
  return returning.split(',').map((column) => column.trim());
}

function createContext(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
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

function createRecord(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '0.5',
    created_at: at(1),
    updated_at: at(2),
    ...overrides,
  };
}

function at(day: number): Date {
  return new Date(Date.UTC(2024, 5, day));
}
