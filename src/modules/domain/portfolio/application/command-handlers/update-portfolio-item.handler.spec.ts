import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Quantity } from '@common/value-objects/quantity';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemUpdatedEvent } from '@domain/portfolio/application/events/portfolio-item.updated.event';
import { UpdatePortfolioItemCommand } from '@domain/portfolio/application/commands/update-portfolio-item.cmd';
import { UpdatePortfolioItemCommandHandler } from './update-portfolio-item.handler';

const now = new Date('2024-06-01T00:00:00.000Z');

describe('UpdatePortfolioItemCommandHandler', () => {
  const context = createContext();

  let portfolioFindById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let assetFindById: jest.MockedFunction<IAssetRepository['findById']>;
  let itemFindByIdForUpdate: jest.MockedFunction<
    IPortfolioItemRepository['findByIdForUpdate']
  >;
  let itemLockTree: jest.MockedFunction<IPortfolioRepository['lockTree']>;
  let save: jest.MockedFunction<IPortfolioItemRepository['save']>;
  let publish: jest.MockedFunction<IEventPublisher['publish']>;
  let startTransaction: jest.MockedFunction<
    IDatabaseConnection['startTransaction']
  >;
  let commitTransaction: jest.MockedFunction<
    IDatabaseConnection['commitTransaction']
  >;
  let rollbackTransaction: jest.MockedFunction<
    IDatabaseConnection['rollbackTransaction']
  >;
  let handler: UpdatePortfolioItemCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    portfolioFindById = jest
      .fn()
      .mockResolvedValue(Result.success(createPortfolio()));
    assetFindById = jest.fn().mockResolvedValue(Result.success(createAsset()));
    itemFindByIdForUpdate = jest
      .fn()
      .mockResolvedValue(Result.success(createItem()));
    itemLockTree = jest.fn().mockResolvedValue(Result.success());
    save = jest.fn().mockResolvedValue(Result.success(createItemRecord()));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new UpdatePortfolioItemCommandHandler(
      portfolioFake({
        findById: portfolioFindById,
        lockTree: itemLockTree,
      }),
      assetFake({ findById: assetFindById }),
      itemFake({ findByIdForUpdate: itemFindByIdForUpdate, save }),
      databaseFake({
        startTransaction,
        commitTransaction,
        rollbackTransaction,
      }),
      { publish },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('changes the quantity and writes portfolio-item.updated with the market price', async () => {
    const command = new UpdatePortfolioItemCommand(
      'portfolio-1',
      'item-1',
      quantity('2'),
    );

    const result = await handler.handle(context, command);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(portfolioFindById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(itemFindByIdForUpdate).toHaveBeenCalledWith(context, 'item-1');
    expect(assetFindById).toHaveBeenCalledWith(context, 'asset-1');
    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        id: 'item-1',
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-1',
        quantity: '2',
        created_at: new Date('2024-01-01T00:00:00.000Z'),
        updated_at: now,
      }),
    );
    expect(publishedEvent(publish).toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.updated',
      type: 'portfolio-item',
      payload_id: 'item-1',
      data: {
        id: 'item-1',
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-1',
        quantity_before: '0.5',
        quantity_after: '2',
        quantity_delta: '1.5',
        price: 1000000,
        price_source: 'market',
        price_updated_at: new Date('2024-05-01T00:00:00.000Z'),
      },
      created_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(itemLockTree)).toBeLessThan(callOrder(portfolioFindById));
    expect(callOrder(portfolioFindById)).toBeLessThan(
      callOrder(itemFindByIdForUpdate),
    );
    expect(callOrder(itemFindByIdForUpdate)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
  });

  it('writes a negative delta when the quantity decreases', async () => {
    itemFindByIdForUpdate.mockResolvedValue(
      Result.success(createItem({ quantity: '2' })),
    );

    await handler.handle(
      context,
      new UpdatePortfolioItemCommand('portfolio-1', 'item-1', quantity('0.5')),
    );

    expect(publishedEvent(publish).toRecord().data).toEqual(
      expect.objectContaining({
        quantity_before: '2',
        quantity_after: '0.5',
        quantity_delta: '-1.5',
      }),
    );
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    portfolioFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(itemFindByIdForUpdate).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio portfolio-1 not found'),
    );
  });

  it('returns 404 and rolls back when the item does not exist', async () => {
    itemFindByIdForUpdate.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(assetFindById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('returns 404 and rolls back when the item belongs to another portfolio', async () => {
    itemFindByIdForUpdate.mockResolvedValue(
      Result.success(createItem({ portfolio_id: 'portfolio-2' })),
    );

    const result = await handler.handle(context, createCommand());

    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('returns 404 and rolls back when the asset does not exist', async () => {
    assetFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Asset asset-1 not found'),
    );
  });

  it('refuses a non-positive quantity before the transaction', async () => {
    const result = await handler.handle(
      context,
      new UpdatePortfolioItemCommand('portfolio-1', 'item-1', quantity('0')),
    );

    expect(startTransaction).not.toHaveBeenCalled();
    expect(itemFindByIdForUpdate).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Portfolio item quantity must be positive'),
    );
  });

  it('reads quantity_before from the locked row, not a stale snapshot', async () => {
    itemFindByIdForUpdate.mockResolvedValue(
      Result.success(createItem({ quantity: '2' })),
    );

    await handler.handle(
      context,
      new UpdatePortfolioItemCommand('portfolio-1', 'item-1', quantity('3')),
    );

    expect(publishedEvent(publish).toRecord().data).toEqual(
      expect.objectContaining({
        quantity_before: '2',
        quantity_after: '3',
        quantity_delta: '1',
      }),
    );
  });

  it('rolls back when the tree lock cannot be taken', async () => {
    const error = new Error('lock failed');
    itemLockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(itemFindByIdForUpdate).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the item cannot be saved', async () => {
    save.mockResolvedValue(Result.fail(new Error('save failed')));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back when the event cannot be written', async () => {
    publish.mockResolvedValue(Result.fail(new Error('event insert failed')));

    const result = await handler.handle(context, createCommand());

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('returns the error when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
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

function databaseFake(
  methods: Partial<IDatabaseConnection>,
): IDatabaseConnection {
  return {
    query: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    ...methods,
  };
}

function quantity(input: string): Quantity {
  return Quantity.fromDecimal(input)?.value;
}

function createCommand(): UpdatePortfolioItemCommand {
  return new UpdatePortfolioItemCommand('portfolio-1', 'item-1', quantity('2'));
}

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): PortfolioItemUpdatedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof PortfolioItemUpdatedEvent)) {
    throw new Error('Expected PortfolioItemUpdatedEvent to be published');
  }

  return event;
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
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
    price: 1000000,
    rate: 1,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-05-01T00:00:00.000Z'),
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

function createItemRecord(): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '2',
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: now,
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
