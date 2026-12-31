import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Quantity } from '@common/value-objects/quantity';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { toDatabaseError } from '@infrastructure/database/database.error';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemCreatedEvent } from '@domain/portfolio/application/events/portfolio-item.created.event';
import { CreatePortfolioItemCommand } from '@domain/portfolio/application/commands/create-portfolio-item.cmd';
import { CreatePortfolioItemCommandHandler } from './create-portfolio-item.handler';

const now = new Date('2024-06-01T00:00:00.000Z');

describe('CreatePortfolioItemCommandHandler', () => {
  const context = createContext();

  let portfolioFindById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let itemLockTree: jest.MockedFunction<IPortfolioRepository['lockTree']>;
  let assetFindById: jest.MockedFunction<IAssetRepository['findById']>;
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
  let handler: CreatePortfolioItemCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    portfolioFindById = jest
      .fn()
      .mockResolvedValue(Result.success(createPortfolio()));
    itemLockTree = jest.fn().mockResolvedValue(Result.success());
    assetFindById = jest.fn().mockResolvedValue(Result.success(createAsset()));
    save = jest.fn().mockResolvedValue(Result.success(createItemRecord()));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new CreatePortfolioItemCommandHandler(
      portfolioFake({ findById: portfolioFindById, lockTree: itemLockTree }),
      assetFake({ findById: assetFindById }),
      itemFake({ save }),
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

  it('saves the item and writes portfolio-item.created with the user price', async () => {
    const command = new CreatePortfolioItemCommand(
      'portfolio-1',
      'asset-1',
      quantity('0.5'),
      Price.fromDecimal('100.5')?.value,
      new Date('2024-01-15T12:00:00.000Z'),
    );

    const result = await handler.handle(context, command);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(portfolioFindById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(assetFindById).toHaveBeenCalledWith(context, 'asset-1');
    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-1',
        quantity: '0.5',
      }),
    );
    expect(publishedEvent(publish).toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.created',
      type: 'portfolio-item',
      payload_id: 'item-1',
      data: {
        id: 'item-1',
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-1',
        quantity_before: '0',
        quantity_after: '0.5',
        quantity_delta: '0.5',
        price: 10050000000,
        price_source: 'user',
        price_updated_at: new Date('2024-05-01T00:00:00.000Z'),
        purchased_at: new Date('2024-01-15T12:00:00.000Z'),
      },
      created_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(itemLockTree)).toBeLessThan(callOrder(portfolioFindById));
    expect(callOrder(portfolioFindById)).toBeLessThan(callOrder(save));
    expect(callOrder(assetFindById)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
  });

  it('takes the market price when the request has none and omits purchased_at', async () => {
    const command = new CreatePortfolioItemCommand(
      'portfolio-1',
      'asset-1',
      quantity('0.5'),
    );

    await handler.handle(context, command);

    const event = publishedEvent(publish).toRecord();
    expect(event.data).toEqual(
      expect.objectContaining({
        price: 1000000000000,
        price_source: 'market',
        price_updated_at: new Date('2024-05-01T00:00:00.000Z'),
      }),
    );
    expect(event.data).not.toHaveProperty('purchased_at');
  });

  it('takes the tree lock first and rolls back when it fails', async () => {
    const error = new Error('lock failed');
    itemLockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(assetFindById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    portfolioFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(assetFindById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio portfolio-1 not found'),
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

  it('returns 409 and rolls back when the asset already exists in the portfolio', async () => {
    const failure = Object.assign(new Error('duplicate key'), {
      code: '23505',
    });
    save.mockResolvedValue(Result.fail(toDatabaseError(failure)));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new ConflictError(
        'Asset asset-1 already exists in portfolio portfolio-1',
      ),
    );
  });

  it('refuses a non-positive quantity before the transaction', async () => {
    const result = await handler.handle(
      context,
      new CreatePortfolioItemCommand('portfolio-1', 'asset-1', quantity('0')),
    );

    expect(startTransaction).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Portfolio item quantity must be positive'),
    );
  });

  it('returns the original error when a non-unique save fails', async () => {
    const error = new Error('connection failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back the item when the event cannot be written', async () => {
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
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the error when the transaction cannot be committed', async () => {
    commitTransaction.mockResolvedValue(
      Result.fail(new Error('commit failed')),
    );

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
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

function createCommand(): CreatePortfolioItemCommand {
  return new CreatePortfolioItemCommand(
    'portfolio-1',
    'asset-1',
    quantity('0.5'),
  );
}

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): PortfolioItemCreatedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof PortfolioItemCreatedEvent)) {
    throw new Error('Expected PortfolioItemCreatedEvent to be published');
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
    price: 1000000000000,
    rate: 1,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-05-01T00:00:00.000Z'),
  };
}

function createItemRecord() {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '0.5',
    created_at: now,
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
