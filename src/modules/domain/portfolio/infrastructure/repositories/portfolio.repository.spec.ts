import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import {
  PORTFOLIO_TREE_LOCK_KEY,
  PORTFOLIO_TREE_LOCK_QUERY,
} from './portfolio.queries';
import { PortfolioRepository } from './portfolio.repository';

describe('PortfolioRepository', () => {
  const context = createContext();
  let query: jest.MockedFunction<IDatabaseConnection['query']>;
  let repository: PortfolioRepository;

  beforeEach(() => {
    query = jest.fn();
    repository = new PortfolioRepository({
      query,
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
    });
  });

  describe('save', () => {
    it('inserts a portfolio when the locked row does not exist', async () => {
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
      expect(calledSql(query, 1)).toContain('INSERT INTO portfolios');
      expect(returningColumns(calledSql(query, 1))).toEqual(portfolioColumns);
      expect(calledParams(query, 1)).toEqual([
        record.id,
        record.name,
        record.parent_id,
        record.position_source,
        record.account_id,
        record.auto_add,
        record.auto_delete,
        record.created_at,
        record.updated_at,
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(stored);
    });

    it('locks the existing row and updates name, parent and updated_at', async () => {
      const record = createRecord({
        name: 'Broker 2',
        parent_id: 'parent-1',
        updated_at: new Date('2024-07-01T00:00:00.000Z'),
      });
      const stored = createRecord({
        name: 'Broker 2',
        parent_id: 'parent-1',
        created_at: new Date('2024-01-01T00:00:00.000Z'),
        updated_at: new Date('2024-07-01T00:00:00.000Z'),
      });
      query
        .mockResolvedValueOnce(Result.success([createRecord()]))
        .mockResolvedValueOnce(Result.success([stored]));

      const result = await repository.save(context, record);

      expect(calledSql(query)).toContain('FOR UPDATE');
      expect(calledSql(query, 1)).toContain('UPDATE portfolios');
      expect(calledSql(query, 1)).toContain('parent_id = $3');
      expect(calledSql(query, 1)).toContain('updated_at = $8');
      expect(calledSql(query, 1)).not.toContain('created_at =');
      expect(returningColumns(calledSql(query, 1))).toEqual(portfolioColumns);
      expect(calledParams(query, 1)).toEqual([
        record.id,
        record.name,
        record.parent_id,
        record.position_source,
        record.account_id,
        record.auto_add,
        record.auto_delete,
        record.updated_at,
      ]);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(stored);
    });

    it('returns every bound portfolio', async () => {
      const bound = createRecord({
        id: 'portfolio-2',
        position_source: 'bybit',
      });
      query.mockResolvedValue(Result.success([bound]));

      const result = await repository.listBound(context);

      expect(calledSql(query)).toContain('WHERE position_source IS NOT NULL');
      expect(calledSql(query)).toContain('ORDER BY created_at ASC, id ASC');
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([bound]);
    });

    it('returns an empty list when nothing is bound', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.listBound(context);

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([]);
    });

    it('returns the database error for the bound list', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.listBound(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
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
        new AppError('Portfolio portfolio-1 was not saved'),
      );
    });
  });

  describe('findById', () => {
    it('returns the record', async () => {
      const record = createRecord();
      query.mockResolvedValue(Result.success([record]));

      const result = await repository.findById(context, 'portfolio-1');

      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(calledSql(query)).not.toContain('FOR UPDATE');
      expect(calledParams(query)).toEqual(['portfolio-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an empty result when the portfolio does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findById(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findById(context, 'portfolio-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('list', () => {
    it('returns every portfolio ordered by creation date', async () => {
      const records = [
        createRecord({ id: 'portfolio-1', created_at: at(1) }),
        createRecord({ id: 'portfolio-2', created_at: at(2) }),
      ];
      query.mockResolvedValue(Result.success(records));

      const result = await repository.list(context);

      expect(calledSql(query)).toContain('ORDER BY created_at ASC, id ASC');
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

      const result = await repository.deleteById(context, 'portfolio-1');

      expect(calledSql(query)).toContain('DELETE FROM portfolios');
      expect(calledSql(query)).toContain('WHERE id = $1');
      expect(returningColumns(calledSql(query))).toEqual(portfolioColumns);
      expect(calledParams(query)).toEqual(['portfolio-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(record);
    });

    it('returns an empty result when the portfolio does not exist', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.deleteById(context, 'missing');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('returns the database error', async () => {
      const error = new Error('delete failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.deleteById(context, 'portfolio-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('findDescendantIds', () => {
    it('returns the ids of every descendant without the portfolio itself', async () => {
      query.mockResolvedValue(
        Result.success([{ id: 'child-1' }, { id: 'grandchild-1' }]),
      );

      const result = await repository.findDescendantIds(context, 'root-1');

      expect(calledSql(query)).toContain('WITH RECURSIVE');
      expect(calledSql(query)).toContain('parent_id = $1');
      expect(calledParams(query)).toEqual(['root-1']);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(['child-1', 'grandchild-1']);
    });

    it('returns an empty list when the portfolio has no children', async () => {
      query.mockResolvedValue(Result.success([]));

      const result = await repository.findDescendantIds(context, 'root-1');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([]);
    });

    it('returns the database error', async () => {
      const error = new Error('select failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.findDescendantIds(context, 'root-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });

  describe('lockTree', () => {
    it('takes the advisory transaction lock with the tree lock key', async () => {
      query.mockResolvedValue(Result.success([{ lock: true }]));

      const result = await repository.lockTree(context);

      expect(calledSql(query)).toBe(PORTFOLIO_TREE_LOCK_QUERY);
      expect(calledSql(query)).toContain('pg_advisory_xact_lock');
      expect(calledParams(query)).toEqual([PORTFOLIO_TREE_LOCK_KEY]);
      expect(result.isSuccess()).toBe(true);
    });

    it('returns the database error', async () => {
      const error = new Error('lock failed');
      query.mockResolvedValue(Result.fail(error));

      const result = await repository.lockTree(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });
});

const portfolioColumns = [
  'id',
  'name',
  'parent_id',
  'position_source',
  'account_id',
  'auto_add',
  'auto_delete',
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
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    position_source: null,
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: at(1),
    updated_at: at(2),
    ...overrides,
  };
}

function at(day: number): Date {
  return new Date(Date.UTC(2024, 5, day));
}
