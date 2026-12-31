import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { GetBalancesQuery } from '../queries/get-balances.query';
import { GetBalancesQueryHandler } from './get-balances.handler';

describe('GetBalancesQueryHandler', () => {
  const context = createContext();
  let portfolioList: jest.MockedFunction<IPortfolioRepository['list']>;
  let itemList: jest.MockedFunction<IPortfolioItemRepository['list']>;
  let assetFindByIds: jest.MockedFunction<IAssetRepository['findByIds']>;
  let handler: GetBalancesQueryHandler;

  beforeEach(() => {
    portfolioList = jest.fn().mockResolvedValue(Result.success([createPortfolio()]));
    itemList = jest.fn().mockResolvedValue(Result.success([createItem()]));
    assetFindByIds = jest.fn().mockResolvedValue(Result.success([createAsset()]));
    handler = new GetBalancesQueryHandler(
      portfolioFake({ list: portfolioList }),
      itemFake({ list: itemList }),
      assetFake({ findByIds: assetFindByIds }),
    );
  });

  it('feeds the three readings into the calculation', async () => {
    const result = await handler.handle(context, new GetBalancesQuery());

    expect(portfolioList).toHaveBeenCalledTimes(1);
    expect(portfolioList).toHaveBeenCalledWith(context);
    expect(itemList).toHaveBeenCalledTimes(1);
    expect(itemList).toHaveBeenCalledWith(context);
    expect(assetFindByIds).toHaveBeenCalledTimes(1);
    expect(assetFindByIds).toHaveBeenCalledWith(context, ['asset-1']);
    expect(result.isSuccess()).toBe(true);
    expect(result.value?.currency).toBe('usd');
    expect(result.value?.total).toBe('2');
    expect(result.value?.nodes).toHaveLength(1);
  });

  it('passes an empty id list to the repository when there are no items', async () => {
    itemList.mockResolvedValue(Result.success([]));

    await handler.handle(context, new GetBalancesQuery());

    expect(assetFindByIds).toHaveBeenCalledWith(context, []);
  });

  it('returns the portfolio repository error', async () => {
    const error = new Error('portfolios failed');
    portfolioList.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, new GetBalancesQuery());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the item repository error', async () => {
    const error = new Error('items failed');
    itemList.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, new GetBalancesQuery());

    expect(assetFindByIds).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the asset repository error', async () => {
    const error = new Error('assets failed');
    assetFindByIds.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, new GetBalancesQuery());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the calculation error as is', async () => {
    itemList.mockResolvedValue(
      Result.success([createItem({ quantity: 'abc' })]),
    );

    const result = await handler.handle(context, new GetBalancesQuery());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Invalid quantity: abc'),
    );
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
    ...methods,
  } as unknown as IPortfolioRepository;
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
  } as unknown as IPortfolioItemRepository;
}

function assetFake(methods: Partial<IAssetRepository>): IAssetRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findBySlug: jest.fn(),
    findByName: jest.fn(),
    findByType: jest.fn(),
    list: jest.fn(),
    search: jest.fn(),
    ...methods,
  } as unknown as IAssetRepository;
}

function createPortfolio(): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
  };
}

function createAsset(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 100000000,
    rate: 1,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}

function createItem(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '2',
    created_at: new Date('2024-02-01T00:00:00.000Z'),
    updated_at: new Date('2024-02-01T00:00:00.000Z'),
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
