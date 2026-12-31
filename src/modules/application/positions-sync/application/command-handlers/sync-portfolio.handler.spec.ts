import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { ICreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import {
  IPortfolioItemRepository,
} from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import {
  IPortfolioRepository,
} from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import {
  IPositionSources,
} from '@application/investment-providers/application/position-source.interface';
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
  let createAsset: jest.Mock;
  let createItem: jest.Mock;
  let updateItem: jest.Mock;
  let deleteItem: jest.Mock;
  let positions: jest.Mock;
  let handler: SyncPortfolioCommandHandler;

  beforeEach(() => {
    findById = jest
      .fn()
      .mockResolvedValue(Result.success(boundPortfolio()));
    findByPortfolio = jest.fn().mockResolvedValue(Result.success([]));
    findBySlug = jest.fn().mockResolvedValue(Result.success([btcAsset]));
    createAsset = jest.fn().mockImplementation((_context, command) =>
      Promise.resolve(
        Result.success({
          id: 'asset-new',
          name: command.name,
          slug: command.slug.value,
          type: command.type,
          price: command.price.minor,
          rate: command.rate,
          created_at: new Date('2026-01-01T00:00:00.000Z'),
          updated_at: new Date('2026-01-01T00:00:00.000Z'),
        } satisfies AssetRecord),
      ),
    );
    createItem = jest.fn().mockImplementation((_context, command) =>
      Promise.resolve(
        Result.success(itemRecord({ asset_id: command.assetId })),
      ),
    );
    updateItem = jest.fn().mockImplementation((_context, command) =>
      Promise.resolve(
        Result.success(itemRecord({ asset_id: 'asset-btc' })),
      ),
    );
    deleteItem = jest
      .fn()
      .mockResolvedValue(Result.success(itemRecord()));
    positions = jest.fn().mockResolvedValue(
      Result.success([
        { name: 'BTC', slug: 'btc', type: 'crypto', quantity: '2' },
      ]),
    );

    handler = new SyncPortfolioCommandHandler(
      fake<IPortfolioRepository>({ findById }),
      fake<IPortfolioItemRepository>({ findByPortfolio }),
      fake<IAssetRepository>({ findBySlug }),
      fake<CreateAssetCommandHandler>({ handle: createAsset }),
      fake<CreatePortfolioItemCommandHandler>({ handle: createItem }),
      fake<UpdatePortfolioItemCommandHandler>({ handle: updateItem }),
      fake<DeletePortfolioItemCommandHandler>({ handle: deleteItem }),
      fake<IPositionSources>({
        names: ['bybit'],
        forSource: (name) =>
          name === 'bybit'
            ? { name, positions: positions as never }
            : undefined,
      }),
    );
  });

  it('creates the asset with a zero price and the item for a new record', async () => {
    findBySlug.mockResolvedValue(Result.success([]));

    const result = await handler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );

    expect(positions).toHaveBeenCalledWith(context, 'account-1');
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
    findByPortfolio.mockResolvedValue(
      Result.success([itemRecord()]),
    );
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
    findByPortfolio.mockResolvedValue(
      Result.success([itemRecord()]),
    );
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
    account_id: 'account-1',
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
