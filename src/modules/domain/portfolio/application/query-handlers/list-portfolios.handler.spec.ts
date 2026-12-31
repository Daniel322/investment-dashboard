import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { ListPortfoliosQuery } from '@domain/portfolio/application/queries/list-portfolios.query';
import { ListPortfoliosQueryHandler } from './list-portfolios.handler';

describe('ListPortfoliosQueryHandler', () => {
  const context = createContext();
  let list: jest.MockedFunction<IPortfolioRepository['list']>;
  let handler: ListPortfoliosQueryHandler;

  beforeEach(() => {
    list = jest.fn().mockResolvedValue(Result.success([]));
    handler = new ListPortfoliosQueryHandler(
      repositoryFake({ list }) as unknown as IPortfolioRepository,
    );
  });

  it('asks the repository for every portfolio once', async () => {
    list.mockResolvedValue(Result.success([createRecord()]));

    const result = await handler.handle(context, new ListPortfoliosQuery());

    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith(context);
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual([createRecord()]);
  });

  it('returns the portfolios flattened: parent before children', async () => {
    const root1 = createRecord({ id: 'root-1', created_at: at(1) });
    const root2 = createRecord({ id: 'root-2', created_at: at(2) });
    const child = createRecord({
      id: 'child-1',
      parent_id: 'root-1',
      created_at: at(3),
    });
    list.mockResolvedValue(Result.success([root1, root2, child]));

    const result = await handler.handle(context, new ListPortfoliosQuery());

    expect(result.isSuccess()).toBe(true);
    expect(result.value.map((record) => record.id)).toEqual([
      'root-1',
      'child-1',
      'root-2',
    ]);
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    list.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, new ListPortfoliosQuery());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(methods: Partial<IPortfolioRepository>): object {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    list: jest.fn(),
    deleteById: jest.fn(),
    findDescendantIds: jest.fn(),
    lockTree: jest.fn(),
    listBound: jest.fn(),
    ...methods,
  };
}

function createRecord(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: at(1),
    updated_at: at(1),
    ...overrides,
  };
}

function at(day: number): Date {
  return new Date(Date.UTC(2024, 5, day));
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
