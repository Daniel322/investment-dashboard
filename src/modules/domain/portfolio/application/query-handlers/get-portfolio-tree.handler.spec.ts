import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { PortfolioTreeNode } from '@domain/portfolio/application/queries/portfolio-tree';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { GetPortfolioTreeQuery } from '../queries/get-portfolio-tree.query';
import { GetPortfolioTreeQueryHandler } from './get-portfolio-tree.handler';

describe('GetPortfolioTreeQueryHandler', () => {
  const context = createContext();
  let list: jest.MockedFunction<IPortfolioRepository['list']>;
  let handler: GetPortfolioTreeQueryHandler;

  beforeEach(() => {
    list = jest.fn().mockResolvedValue(Result.success([]));
    handler = new GetPortfolioTreeQueryHandler(
      repositoryFake({ list }) as unknown as IPortfolioRepository,
    );
  });

  it('builds the tree from one list call', async () => {
    const root = createRecord({ id: 'root-1', created_at: at(1) });
    const child = createRecord({
      id: 'child-1',
      parent_id: 'root-1',
      created_at: at(2),
    });
    const other = createRecord({ id: 'root-2', created_at: at(3) });
    list.mockResolvedValue(Result.success([root, child, other]));

    const result = await handler.handle(context, new GetPortfolioTreeQuery());

    expect(list).toHaveBeenCalledTimes(1);
    expect(result.isSuccess()).toBe(true);
    const tree = result.value as PortfolioTreeNode[];
    expect(tree).toEqual([
      { ...root, children: [{ ...child, children: [] }] },
      { ...other, children: [] },
    ]);
  });

  it('returns an empty array when there are no portfolios', async () => {
    list.mockResolvedValue(Result.success([]));

    const result = await handler.handle(context, new GetPortfolioTreeQuery());

    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual([]);
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    list.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, new GetPortfolioTreeQuery());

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
    ...methods,
  };
}

function createRecord(overrides: Partial<PortfolioRecord> = {}): PortfolioRecord {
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
