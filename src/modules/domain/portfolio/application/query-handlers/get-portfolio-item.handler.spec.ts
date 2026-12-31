import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { GetPortfolioItemQuery } from '@domain/portfolio/application/queries/get-portfolio-item.query';
import { GetPortfolioItemQueryHandler } from './get-portfolio-item.handler';

describe('GetPortfolioItemQueryHandler', () => {
  const context = createContext();
  let portfolioFindById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let itemFindById: jest.MockedFunction<IPortfolioItemRepository['findById']>;
  let handler: GetPortfolioItemQueryHandler;

  beforeEach(() => {
    portfolioFindById = jest
      .fn()
      .mockResolvedValue(Result.success(createPortfolio()));
    itemFindById = jest.fn().mockResolvedValue(Result.success(createItem()));
    handler = new GetPortfolioItemQueryHandler(
      portfolioFake({ findById: portfolioFindById }),
      itemFake({ findById: itemFindById }),
    );
  });

  it('returns the item searched inside the portfolio from the path', async () => {
    const result = await handler.handle(
      context,
      new GetPortfolioItemQuery('portfolio-1', 'item-1'),
    );

    expect(portfolioFindById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(itemFindById).toHaveBeenCalledWith(context, 'item-1');
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(createItem());
  });

  it('returns 404 when the portfolio does not exist', async () => {
    portfolioFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new GetPortfolioItemQuery('portfolio-1', 'item-1'),
    );

    expect(itemFindById).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio portfolio-1 not found'),
    );
  });

  it('returns 404 when the item does not exist', async () => {
    itemFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new GetPortfolioItemQuery('portfolio-1', 'item-1'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('returns 404 when the item belongs to another portfolio', async () => {
    itemFindById.mockResolvedValue(
      Result.success(createItem({ portfolio_id: 'portfolio-2' })),
    );

    const result = await handler.handle(
      context,
      new GetPortfolioItemQuery('portfolio-1', 'item-1'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    itemFindById.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new GetPortfolioItemQuery('portfolio-1', 'item-1'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function portfolioFake(
  methods: Partial<IPortfolioRepository>,
): IPortfolioRepository {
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

function itemFake(
  methods: Partial<IPortfolioItemRepository>,
): IPortfolioItemRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIdForUpdate: jest.fn(),
    list: jest.fn(),
    findByPortfolio: jest.fn(),
    deleteById: jest.fn(),
    ...methods,
  };
}

function createPortfolio() {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
  };
}

function createItem(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '0.5',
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
