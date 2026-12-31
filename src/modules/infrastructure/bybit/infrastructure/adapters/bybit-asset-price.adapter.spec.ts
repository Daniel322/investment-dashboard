import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';
import { BybitError } from '@infrastructure/bybit/infrastructure/services/bybit.error';
import { BybitAssetPriceAdapter } from './bybit-asset-price.adapter';

describe('BybitAssetPriceAdapter', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');
  const RETRY_DELAY_MS = 1_000;

  let getPrice: jest.MockedFunction<IBybitService['getPrice']>;
  let adapter: BybitAssetPriceAdapter;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    getPrice = jest
      .fn()
      .mockResolvedValue(Result.success(Price.fromMinor(9754321)));
    adapter = new BybitAssetPriceAdapter({
      getPrice,
      getBalance: jest.fn(),
      getPositions: jest.fn(),
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('serves crypto assets', () => {
    expect(adapter.assetTypes).toEqual([EAssetType.Crypto]);
  });

  it('asks Bybit for the USDT ticker of the slug', async () => {
    const result = await adapter.getPrice(context, createRecord());

    expect(getPrice).toHaveBeenCalledWith(context, 'BTCUSDT');
    expect(result.value.minor).toBe(9754321);
  });

  it('does not ask Bybit for an invalid slug', async () => {
    const result = await adapter.getPrice(
      context,
      createRecord({ slug: 'broken coin' }),
    );

    expect(getPrice).not.toHaveBeenCalled();
    expect(result.exception).toEqual(new AppError('Invalid slug: broken coin'));
  });

  it('repeats the request when Bybit fails with a retriable error', async () => {
    getPrice.mockResolvedValueOnce(
      Result.fail(
        new BybitError('Failed to get BTCUSDT price from Bybit: HTTP 502', {
          status: 502,
          retriable: true,
        }),
      ),
    );

    const pending = adapter.getPrice(context, createRecord());
    await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(getPrice).toHaveBeenCalledTimes(1);

    const result = await finish(pending);

    expect(getPrice).toHaveBeenCalledTimes(2);
    expect(result.value.minor).toBe(9754321);
  });

  it('does not repeat the request when the error is not retriable', async () => {
    const error = new BybitError('Ticker BTCUSDT not found on Bybit', {
      status: 200,
      retriable: false,
    });
    getPrice.mockResolvedValueOnce(Result.fail(error));

    const result = await adapter.getPrice(context, createRecord());

    expect(getPrice).toHaveBeenCalledTimes(1);
    expect(result.exception).toBe(error);
  });
});

/** Прокручивает все паузы повторов и ждёт завершения адаптера. */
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
