import { Logger } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { BybitError } from '@infrastructure/bybit/application/bybit.error';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';
import { DatabaseError } from '@infrastructure/database/database.error';
import { AssetPriceUpdatedEvent } from '@domain/asset/application/events/asset-price-updated.event';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { Event } from '@domain/event/domain/event.model';
import { UpdateAssetPricesCommand } from '../commands/update-asset-prices.cmd';
import { UpdateAssetPricesCommandHandler } from './update-asset-prices.handler';

describe('UpdateAssetPricesCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');
  const RETRY_DELAY_MS = 1_000;
  const command = new UpdateAssetPricesCommand(EAssetType.Crypto);

  const bitcoin = createRecord({ id: 'asset-1', name: 'Bitcoin', slug: 'btc' });
  const ethereum = createRecord({
    id: 'asset-2',
    name: 'Ethereum',
    slug: 'eth',
  });

  let findByType: jest.MockedFunction<IAssetRepository['findByType']>;
  let getPrice: jest.MockedFunction<IBybitService['getPrice']>;
  let publish: jest.MockedFunction<IEventPublisher['publish']>;
  let warn: jest.SpyInstance;
  let handler: UpdateAssetPricesCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    findByType = jest
      .fn()
      .mockResolvedValue(Result.success([bitcoin, ethereum]));
    getPrice = jest
      .fn()
      .mockImplementation((_context: IContext, symbol) =>
        Promise.resolve(
          symbol === 'BTCUSDT'
            ? Result.success(Price.fromMinor(9754321))
            : Result.success(Price.fromMinor(250000)),
        ),
      );
    publish = jest
      .fn()
      .mockImplementation((_context: IContext, event: Event) =>
        Promise.resolve(Result.success({ ...event.toRecord(), id: 1 })),
      );
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    handler = new UpdateAssetPricesCommandHandler(
      {
        save: jest.fn(),
        findById: jest.fn(),
        findBySlug: jest.fn(),
        findByName: jest.fn(),
        findByType,
        list: jest.fn(),
        search: jest.fn(),
      },
      { getPrice, getBalance: jest.fn() },
      { publish },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('fetches every crypto asset price by ticker and stores one event per asset', async () => {
    const result = await handler.handle(context, command);

    expect(findByType).toHaveBeenCalledWith(context, EAssetType.Crypto);
    expect(symbolsRequested(getPrice)).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(publishedEvents(publish).map((event) => event.toRecord())).toEqual([
      {
        id: undefined,
        event: 'asset.price-updated',
        type: 'asset',
        payload_id: 'asset-1',
        data: { id: 'asset-1', price: 9754321 },
        created_at: now,
      },
      {
        id: undefined,
        event: 'asset.price-updated',
        type: 'asset',
        payload_id: 'asset-2',
        data: { id: 'asset-2', price: 250000 },
        created_at: now,
      },
    ]);
    expect(callOrder(findByType)).toBeLessThan(callOrder(getPrice));
    expect(callOrder(getPrice, 1)).toBeLessThan(callOrder(publish));
    expect(result.isSuccess()).toBe(true);
    expect(publishedIds(result.value)).toEqual(['asset-1', 'asset-2']);
    expect(result.value.failedPrices).toEqual([]);
    expect(result.value.unpublishedEvents).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('skips an asset whose price cannot be fetched and stores the others', async () => {
    const error = new Error('Ticker ETHUSDT not found on Bybit');
    const solana = createRecord({ id: 'asset-3', name: 'Solana', slug: 'sol' });
    findByType.mockResolvedValue(Result.success([bitcoin, ethereum, solana]));
    getPrice.mockImplementation((_context: IContext, symbol) =>
      Promise.resolve(
        symbol === 'ETHUSDT'
          ? Result.fail(error)
          : Result.success(Price.fromMinor(100)),
      ),
    );

    const result = await handler.handle(context, command);

    expect(symbolsRequested(getPrice)).toEqual([
      'BTCUSDT',
      'ETHUSDT',
      'SOLUSDT',
    ]);
    expect(publishedIds(result.value)).toEqual(['asset-1', 'asset-3']);
    expect(result.value.failedPrices).toEqual([{ asset: ethereum, error }]);
    expect(warn).toHaveBeenCalledWith(
      `Price of Ethereum will not be updated: ${error.message}`,
    );
  });

  it('skips an asset with an invalid slug without asking Bybit', async () => {
    const broken = createRecord({
      id: 'asset-3',
      name: 'Broken',
      slug: 'broken coin',
    });
    findByType.mockResolvedValue(Result.success([broken]));

    const result = await handler.handle(context, command);

    expect(getPrice).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.value.failedPrices).toEqual([
      { asset: broken, error: new AppError('Invalid slug: broken coin') },
    ]);
  });

  it('stores nothing when there are no crypto assets', async () => {
    findByType.mockResolvedValue(Result.success([]));

    const result = await handler.handle(context, command);

    expect(getPrice).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.value).toEqual({
      published: [],
      failedPrices: [],
      unpublishedEvents: [],
    });
  });

  it('stores nothing when every price fails', async () => {
    getPrice.mockResolvedValue(Result.fail(new Error('Bybit is down')));

    const result = await handler.handle(context, command);

    expect(publish).not.toHaveBeenCalled();
    expect(result.value.published).toEqual([]);
    expect(result.value.failedPrices.map(({ asset }) => asset.id)).toEqual([
      'asset-1',
      'asset-2',
    ]);
  });

  it('repeats the price request when Bybit fails with a retriable error', async () => {
    getPrice.mockResolvedValueOnce(
      Result.fail(
        new BybitError('Failed to get BTCUSDT price from Bybit: HTTP 502', {
          status: 502,
          retriable: true,
        }),
      ),
    );

    const pending = handler.handle(context, command);
    await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(getPrice).toHaveBeenCalledTimes(1);

    const result = await finish(pending);

    expect(getPrice).toHaveBeenCalledTimes(3);
    expect(publishedIds(result.value)).toEqual(['asset-1', 'asset-2']);
    expect(result.value.failedPrices).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not repeat the price request when the error is not retriable', async () => {
    const error = new BybitError('Ticker BTCUSDT not found on Bybit', {
      status: 200,
      retriable: false,
    });
    getPrice.mockResolvedValueOnce(Result.fail(error));

    const result = await handler.handle(context, command);

    expect(getPrice).toHaveBeenCalledTimes(2);
    expect(result.value.failedPrices).toEqual([{ asset: bitcoin, error }]);
    expect(publishedIds(result.value)).toEqual(['asset-2']);
  });

  it('fails without touching anything when the type has no price adapter', async () => {
    const result = await handler.handle(
      context,
      new UpdateAssetPricesCommand(EAssetType.Stock),
    );

    expect(findByType).not.toHaveBeenCalled();
    expect(getPrice).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Not implemented: price adapter for asset type "stock"'),
    );
  });

  it('returns the error when assets cannot be loaded', async () => {
    const error = new Error('select failed');
    findByType.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, command);

    expect(getPrice).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('stores the event on the next attempt when storing fails', async () => {
    publish.mockResolvedValueOnce(
      Result.fail(
        new DatabaseError('connection reset', {
          code: 'ECONNRESET',
          retriable: true,
        }),
      ),
    );

    const pending = handler.handle(context, command);
    await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(publish).toHaveBeenCalledTimes(1);

    const result = await finish(pending);

    expect(publish).toHaveBeenCalledTimes(3);
    expect(publishedIds(result.value)).toEqual(['asset-1', 'asset-2']);
    expect(result.value.unpublishedEvents).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    // Событие хранит момент получения цены, а не повтора
    expect(publishedEvents(publish)[0]?.createdAt).toEqual(now);
  });

  it('gives up on an event after the last attempt and stores the next ones', async () => {
    const error = new DatabaseError('insert failed', {
      code: '40001',
      retriable: true,
    });
    publish.mockImplementation((_context: IContext, event: Event) =>
      Promise.resolve(
        event.payloadId === 'asset-1'
          ? Result.fail(error)
          : Result.success({ ...event.toRecord(), id: 1 }),
      ),
    );

    const result = await finish(handler.handle(context, command));

    expect(publish.mock.calls.map(([, event]) => event.payloadId)).toEqual([
      'asset-1',
      'asset-1',
      'asset-1',
      'asset-2',
    ]);
    expect(publishedIds(result.value)).toEqual(['asset-2']);
    const [unpublished] = result.value.unpublishedEvents;
    expect(result.value.unpublishedEvents).toHaveLength(1);
    expect(unpublished?.event).toBeInstanceOf(AssetPriceUpdatedEvent);
    expect(unpublished?.event.payloadId).toBe('asset-1');
    expect(unpublished?.error).toBe(error);
    expect(warn).toHaveBeenCalledWith(
      `Price of asset-1 was not stored: ${error.message}`,
    );
  });

  it('does not repeat storing when the error is not retriable', async () => {
    const error = new AppError('Event asset-1 was not saved');
    publish.mockResolvedValueOnce(Result.fail(error));

    const result = await handler.handle(context, command);

    expect(publish.mock.calls.map(([, event]) => event.payloadId)).toEqual([
      'asset-1',
      'asset-2',
    ]);
    expect(publishedIds(result.value)).toEqual(['asset-2']);
    const [unpublished] = result.value.unpublishedEvents;
    expect(result.value.unpublishedEvents).toHaveLength(1);
    expect(unpublished?.error).toBe(error);
    expect(warn).toHaveBeenCalledWith(
      `Price of asset-1 was not stored: ${error.message}`,
    );
  });
});

function publishedIds(result: {
  published: Array<{ payload_id: string }>;
}): string[] {
  return result.published.map((record) => record.payload_id);
}

function publishedEvents(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): AssetPriceUpdatedEvent[] {
  return publish.mock.calls.map(([, event]) => {
    if (!(event instanceof AssetPriceUpdatedEvent)) {
      throw new Error('Expected AssetPriceUpdatedEvent to be published');
    }

    return event;
  });
}

function symbolsRequested(
  getPrice: jest.MockedFunction<IBybitService['getPrice']>,
): string[] {
  return getPrice.mock.calls.map(([, symbol]) => symbol);
}

function callOrder(
  mock: { mock: { invocationCallOrder: number[] } },
  index = 0,
): number {
  return mock.mock.invocationCallOrder[index] ?? Number.POSITIVE_INFINITY;
}

/** Прокручивает все паузы повторов и ждёт завершения обработчика. */
async function finish<T>(pending: Promise<T>): Promise<T> {
  await jest.advanceTimersByTimeAsync(0);
  await jest.runAllTimersAsync();

  return pending;
}

function createRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'btc',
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
