import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { AssetPriceUpdatedEvent } from '@domain/asset/application/events/asset-price-updated.event';
import { AssetPriceUpdatedEventHandler } from './asset-price-updated.handler';

describe('AssetPriceUpdatedEventHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-15T00:00:00.000Z');

  let findById: jest.MockedFunction<IAssetRepository['findById']>;
  let save: jest.MockedFunction<IAssetRepository['save']>;
  let startTransaction: jest.MockedFunction<
    IDatabaseConnection['startTransaction']
  >;
  let commitTransaction: jest.MockedFunction<
    IDatabaseConnection['commitTransaction']
  >;
  let rollbackTransaction: jest.MockedFunction<
    IDatabaseConnection['rollbackTransaction']
  >;
  let handler: AssetPriceUpdatedEventHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    findById = jest.fn().mockResolvedValue(Result.success(createRecord()));
    save = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord({ price: 12000 })));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new AssetPriceUpdatedEventHandler(
      {
        findById,
        findByIds: jest.fn(),
        save,
        findBySlug: jest.fn(),
        findByName: jest.fn(),
        findByType: jest.fn(),
        list: jest.fn(),
        search: jest.fn(),
      },
      {
        query: jest.fn(),
        startTransaction,
        commitTransaction,
        rollbackTransaction,
      },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('updates the asset price from the event in one transaction', async () => {
    const event = new AssetPriceUpdatedEvent(
      'asset-1',
      Price.fromMinor(12000),
      'adapter',
    );
    const stored = createRecord({ price: 12000, updated_at: now });
    save.mockResolvedValue(Result.success(stored));

    const result = await handler.handle(context, event);

    expect(findById).toHaveBeenCalledWith(context, 'asset-1');
    expect(save).toHaveBeenCalledWith(context, {
      ...createRecord(),
      price: 12000,
      updated_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(startTransaction)).toBeLessThan(callOrder(findById));
    expect(callOrder(findById)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('returns the error and touches nothing when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(findById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the event price is negative', async () => {
    const event = new AssetPriceUpdatedEvent(
      'asset-1',
      Price.fromMinor(-120),
      'adapter',
    );

    const result = await handler.handle(context, event);

    expect(findById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Asset price cannot be negative'),
    );
  });

  it('rolls back when the asset cannot be loaded', async () => {
    const error = new Error('select failed');
    findById.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the asset does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe('Asset asset-1 not found');
  });

  it('rolls back when the asset cannot be saved', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the original error when the rollback also fails', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));
    rollbackTransaction.mockResolvedValue(
      Result.fail(new Error('rollback failed')),
    );

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the error when the transaction cannot be committed', async () => {
    const error = new Error('commit failed');
    commitTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new AssetPriceUpdatedEvent('asset-1', Price.fromMinor(12000), 'adapter'),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

function createRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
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
