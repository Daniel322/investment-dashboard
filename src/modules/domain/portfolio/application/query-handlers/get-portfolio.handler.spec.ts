import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { GetPortfolioQuery } from '@domain/portfolio/application/queries/get-portfolio.query';
import { GetPortfolioQueryHandler } from './get-portfolio.handler';

describe('GetPortfolioQueryHandler', () => {
  const context = createContext();
  let findById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let handler: GetPortfolioQueryHandler;

  beforeEach(() => {
    findById = jest.fn().mockResolvedValue(Result.success(createRecord()));
    handler = new GetPortfolioQueryHandler(
      repositoryFake({ findById }) as unknown as IPortfolioRepository,
    );
  });

  it('returns the portfolio from the repository', async () => {
    const record = createRecord();

    const result = await handler.handle(
      context,
      new GetPortfolioQuery('portfolio-1'),
    );

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(record);
  });

  it('returns 404 when the portfolio does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new GetPortfolioQuery('missing'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio missing not found'),
    );
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    findById.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new GetPortfolioQuery('portfolio-1'),
    );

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
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-05-01T00:00:00.000Z'),
    ...overrides,
  };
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
