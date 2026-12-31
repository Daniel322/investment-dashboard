import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import {
  PositionSource,
  IPositionSources,
} from '@application/investment-providers/application/position-source.interface';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { CreatePortfolioItemCommand } from '@domain/portfolio/application/commands/create-portfolio-item.cmd';
import { SyncPortfolioCommand } from '@application/positions-sync/application/commands/sync-portfolio.cmd';
import { SyncPortfolioCommandHandler } from './sync-portfolio.handler';

const portfolioId = 'portfolio-1';

describe('SyncPortfolioCommandHandler', () => {
  const context = createContext();

  const btcAsset: AssetRecord = {
    id: 'asset-btc',
    name: 'BTC',
    slug: 'btc',
    type: EAssetType.Crypto,
    price: 5030780000000,
    rate: 0,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };

  let findById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let findByPortfolio: jest.MockedFunction<
    IPortfolioItemRepository['findByPortfolio']
  >;
  let findBySlug: jest.MockedFunction<IAssetRepository['findBySlug']>;
  let findByType: jest.MockedFunction<IAssetRepository['findByType']>;
  let createAsset: jest.MockedFunction<CreateAssetCommandHandler['handle']>;
  let createItem: jest.MockedFunction<
    CreatePortfolioItemCommandHandler['handle']
  >;
  let updateItem: jest.MockedFunction<
    UpdatePortfolioItemCommandHandler['handle']
  >;
  let deleteItem: jest.MockedFunction<
    DeletePortfolioItemCommandHandler['handle']
  >;
  let positions: jest.MockedFunction<PositionSource['positions']>;
  let handler: SyncPortfolioCommandHandler;

  beforeEach(() => {
    findById = jest.fn().mockResolvedValue(Result.success(boundPortfolio()));
    findByPortfolio = jest.fn().mockResolvedValue(Result.success([]));
    findBySlug = jest.fn().mockResolvedValue(Result.success([btcAsset]));
    findByType = jest.fn().mockResolvedValue(Result.success([]));
    createAsset = jest
      .fn()
      .mockImplementation((_context: unknown, command: CreateAssetCommand) =>
        Promise.resolve(
          Result.success({
            id: 'asset-new',
            name: command.name,
            slug: command.slug.toString(),
            type: command.type,
            price: command.price.minor,
            rate: command.rate,
            created_at: new Date('2026-01-01T00:00:00.000Z'),
            updated_at: new Date('2026-01-01T00:00:00.000Z'),
          } satisfies AssetRecord),
        ),
      );
    createItem = jest
      .fn()
      .mockImplementation(
        (_context: unknown, command: CreatePortfolioItemCommand) =>
          Promise.resolve(
            Result.success(itemRecord({ asset_id: command.assetId })),
          ),
      );
    updateItem = jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve(Result.success(itemRecord({ asset_id: 'asset-btc' }))),
      );
    deleteItem = jest.fn().mockResolvedValue(Result.success(itemRecord()));
    positions = jest
      .fn()
      .mockResolvedValue(
        Result.success([
          { name: 'BTC', slug: 'btc', type: 'crypto', quantity: '2' },
        ]),
      );

    handler = new SyncPortfolioCommandHandler(
      fake<IPortfolioRepository>({ findById }),
      fake<IPortfolioItemRepository>({ findByPortfolio }),
      fake<IAssetRepository>({ findBySlug, findByType }),
      fake<CreateAssetCommandHandler>({ handle: createAsset }),
      fake<CreatePortfolioItemCommandHandler>({ handle: createItem }),
      fake<UpdatePortfolioItemCommandHandler>({ handle: updateItem }),
      fake<DeletePortfolioItemCommandHandler>({ handle: deleteItem }),
      fake<IPositionSources>({
        names: ['bybit'],
        forSource: (name) =>
          name === 'bybit' ? { name, positions } : undefined,
      }),
    );
  });

  it('creates the asset with a zero price and the item for a new record', async () => {
    findBySlug.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(positions).toHaveBeenCalledWith(context, null);
    expect(createAsset).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        name: 'BTC',
        type: EAssetType.Crypto,
        rate: 0,
      }),
    );
    const assetCommand = createAsset.mock.calls[0][1];
    expect(String(assetCommand.slug)).toBe('btc');
    expect(assetCommand.price.minor).toBe(0);

    expect(createItem).toHaveBeenCalledTimes(1);
    const itemCommand = createItem.mock.calls[0][1];
    expect(itemCommand.portfolioId).toBe(portfolioId);
    expect(itemCommand.assetId).toBe('asset-new');
    expect(itemCommand.quantity.toString()).toBe('2');

    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual({
      createdAssets: ['btc'],
      created: [{ assetId: 'asset-new', quantity: '2' }],
      updated: [],
      deleted: [],
      left: [],
      withoutAsset: [],
      failed: [],
    });
  });

  it('creates only the item when the asset already exists', async () => {
    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(createItem).toHaveBeenCalledTimes(1);
    expect(createItem.mock.calls[0][1].assetId).toBe('asset-btc');
    expect(result.value.created).toEqual([
      { assetId: 'asset-btc', quantity: '2' },
    ]);
  });

  it('updates an existing item when the quantity differs', async () => {
    findByPortfolio.mockResolvedValue(
      Result.success([itemRecord({ quantity: '1' })]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(updateItem).toHaveBeenCalledTimes(1);
    const command = updateItem.mock.calls[0][1];
    expect(command.portfolioId).toBe(portfolioId);
    expect(command.id).toBe('item-1');
    expect(command.quantity.toString()).toBe('2');
    expect(createItem).not.toHaveBeenCalled();
    expect(result.value.updated).toEqual([
      { assetId: 'asset-btc', quantity: '2' },
    ]);
  });

  it('skips an item whose quantity is numerically equal', async () => {
    findByPortfolio.mockResolvedValue(
      Result.success([itemRecord({ quantity: '2.000' })]),
    );
    positions.mockResolvedValue(
      Result.success([
        { name: 'BTC', slug: 'btc', type: 'crypto', quantity: '2' },
      ]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createItem).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
    expect(deleteItem).not.toHaveBeenCalled();
    expect(result.value).toEqual({
      createdAssets: [],
      created: [],
      updated: [],
      deleted: [],
      left: [],
      withoutAsset: [],
      failed: [],
    });
  });

  it('deletes a disappeared item when auto_delete is on', async () => {
    findById.mockResolvedValue(
      Result.success(boundPortfolio({ auto_delete: true })),
    );
    findByPortfolio.mockResolvedValue(Result.success([itemRecord()]));
    positions.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(deleteItem).toHaveBeenCalledTimes(1);
    expect(deleteItem.mock.calls[0][1]).toEqual(
      expect.objectContaining({ portfolioId, id: 'item-1' }),
    );
    expect(result.value.deleted).toEqual([{ assetId: 'asset-btc' }]);
  });

  it('keeps a disappeared item and reports it when auto_delete is off', async () => {
    findByPortfolio.mockResolvedValue(Result.success([itemRecord()]));
    positions.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(deleteItem).not.toHaveBeenCalled();
    expect(result.value.left).toEqual([{ assetId: 'asset-btc' }]);
  });

  it('reports a record without an asset when auto_add is off', async () => {
    findById.mockResolvedValue(
      Result.success(boundPortfolio({ auto_add: false })),
    );
    findBySlug.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(createItem).not.toHaveBeenCalled();
    expect(result.value.withoutAsset).toEqual([{ slug: 'btc' }]);
  });

  it('reports a record with an invalid slug without creating an asset', async () => {
    positions.mockResolvedValue(
      Result.success([
        { name: 'Weird', slug: 'not a slug!', type: 'crypto', quantity: '1' },
      ]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(result.value.failed).toEqual([
      expect.objectContaining({ slug: 'not a slug!' }),
    ]);
  });

  it('reports a record with an unknown type without creating an asset', async () => {
    positions.mockResolvedValue(
      Result.success([
        {
          name: 'FUT',
          slug: 'fut',
          type: 'INSTRUMENT_TYPE_FUTURES',
          quantity: '1',
        },
      ]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(result.value.failed).toEqual([
      expect.objectContaining({ slug: 'fut' }),
    ]);
  });

  it('reports a record with an unreadable quantity', async () => {
    positions.mockResolvedValue(
      Result.success([
        { name: 'BTC', slug: 'btc', type: 'crypto', quantity: 'abc' },
      ]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createItem).not.toHaveBeenCalled();
    expect(result.value.failed).toEqual([
      expect.objectContaining({ slug: 'btc' }),
    ]);
  });

  it('matches the gold record by type without a slug and without creating', async () => {
    const goldAsset: AssetRecord = {
      ...btcAsset,
      id: 'asset-gold',
      name: 'Gold',
      slug: 'gold',
      type: EAssetType.Gold,
    };
    positions.mockResolvedValue(
      Result.success([
        { name: 'Золото', slug: 'gldrub_tom', type: 'gold', quantity: '3' },
      ]),
    );
    findBySlug.mockClear();
    findByType.mockResolvedValue(Result.success([goldAsset]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(findBySlug).not.toHaveBeenCalled();
    expect(findByType).toHaveBeenCalledWith(context, EAssetType.Gold);
    expect(createAsset).not.toHaveBeenCalled();
    expect(createItem.mock.calls[0][1].assetId).toBe('asset-gold');
    expect(result.value.created).toEqual([
      { assetId: 'asset-gold', quantity: '3' },
    ]);
  });

  it('reports gold without an asset when none exists and never creates it', async () => {
    positions.mockResolvedValue(
      Result.success([
        { name: 'Золото', slug: 'gldrub_tom', type: 'gold', quantity: '3' },
      ]),
    );
    findByType.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(result.value.withoutAsset).toEqual([{ slug: 'gldrub_tom' }]);
  });

  it('keeps a gold item matched and untouched across syncs', async () => {
    const goldAsset: AssetRecord = {
      ...btcAsset,
      id: 'asset-gold',
      name: 'Gold',
      slug: 'gold',
      type: EAssetType.Gold,
    };
    positions.mockResolvedValue(
      Result.success([
        { name: 'Золото', slug: 'gldrub_tom', type: 'gold', quantity: '3' },
      ]),
    );
    findByType.mockResolvedValue(Result.success([goldAsset]));
    findByPortfolio.mockResolvedValue(
      Result.success([itemRecord({ asset_id: 'asset-gold', quantity: '3' })]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(deleteItem).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
    expect(result.value).toEqual({
      createdAssets: [],
      created: [],
      updated: [],
      deleted: [],
      left: [],
      withoutAsset: [],
      failed: [],
    });
  });

  it('reports a zero-quantity record without creating an asset', async () => {
    positions.mockResolvedValue(
      Result.success([
        { name: 'BNB', slug: 'bnb', type: 'crypto', quantity: '0' },
      ]),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(createAsset).not.toHaveBeenCalled();
    expect(createItem).not.toHaveBeenCalled();
    expect(result.value.failed).toEqual([
      expect.objectContaining({ slug: 'bnb' }),
    ]);
  });

  it('retirement failure is reported with the asset id', async () => {
    findById.mockResolvedValue(
      Result.success(boundPortfolio({ auto_delete: true })),
    );
    findByPortfolio.mockResolvedValue(Result.success([itemRecord()]));
    positions.mockResolvedValue(Result.success([]));
    deleteItem.mockResolvedValue(Result.fail(new Error('delete failed')));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.value.failed).toEqual([
      { assetId: 'asset-btc', reason: 'delete failed' },
    ]);
  });

  it('fails with not found when the portfolio does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBeInstanceOf(NotFoundError);
    expect(result.exception.message).toBe('Portfolio portfolio-1 not found');
  });

  it('fails with conflict when the portfolio is not bound', async () => {
    findById.mockResolvedValue(Result.success(unboundPortfolio()));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBeInstanceOf(ConflictError);
    expect(result.exception.message).toBe(
      'Portfolio portfolio-1 is not bound to a position source',
    );
  });

  it('rejects bybit binding with an account id', async () => {
    findById.mockResolvedValue(
      Result.success({
        ...boundPortfolio(),
        position_source: 'bybit',
        account_id: 'account-1',
      } as unknown as PortfolioRecord),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe(
      'Account id must be empty for the bybit position source',
    );
    expect(positions).not.toHaveBeenCalled();
  });

  it('fails with conflict when the source is not registered', async () => {
    findById.mockResolvedValue(
      Result.success({
        ...boundPortfolio(),
        position_source: 'binance',
      } as unknown as PortfolioRecord),
    );

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBeInstanceOf(ConflictError);
    expect(positions).not.toHaveBeenCalled();
  });

  it('passes the source failure as is', async () => {
    const error = new Error('bybit down');
    positions.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function fake<T>(methods: Partial<T>): T {
  return methods as T;
}

function boundPortfolio(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: portfolioId,
    name: 'Bybit',
    parent_id: null,
    position_source: 'bybit',
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function unboundPortfolio(): PortfolioRecord {
  return {
    id: portfolioId,
    name: 'Manual',
    parent_id: null,
    position_source: null,
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
  };
}

function itemRecord(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: portfolioId,
    asset_id: 'asset-btc',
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
