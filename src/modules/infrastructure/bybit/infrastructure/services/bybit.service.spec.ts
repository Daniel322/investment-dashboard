import { ConfigService } from '@nestjs/config';
import { AssetOverviewAccountItemV5, RestClientV5 } from 'bybit-api';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { BybitError } from './bybit.error';
import { BybitService } from './bybit.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

jest.mock('bybit-api', () => ({
  RestClientV5: jest.fn(),
}));

describe('BybitService', () => {
  const RestClient = RestClientV5 as unknown as jest.Mock;
  let getQueryApiKey: jest.Mock;
  let getTickers: jest.Mock;
  let getAssetOverview: jest.Mock;

  beforeEach(() => {
    getQueryApiKey = jest.fn();
    getTickers = jest.fn();
    getAssetOverview = jest.fn();
    RestClient.mockImplementation(() => ({
      getQueryApiKey,
      getTickers,
      getAssetOverview,
    }));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates the client with the api key from config and a request timeout', () => {
    new BybitService(createConfig({ testnet: true }));

    expect(RestClient).toHaveBeenCalledWith(
      {
        key: 'api-key',
        secret: 'api-secret',
        testnet: true,
      },
      { timeout: 10_000 },
    );
  });

  it('uses the live environment when testnet is not configured', () => {
    new BybitService(createConfig());

    expect(RestClient).toHaveBeenCalledWith(
      expect.objectContaining({ testnet: false }),
      { timeout: 10_000 },
    );
  });

  it('takes the request timeout from config', () => {
    new BybitService(createConfig({ timeoutMs: 5000 }));

    expect(RestClient).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'api-key' }),
      { timeout: 5000 },
    );
  });

  it('checks the api key on module init', async () => {
    getQueryApiKey.mockResolvedValue({ retCode: 0, retMsg: 'OK' });
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(getQueryApiKey).toHaveBeenCalledTimes(1);
  });

  it('fails module init when bybit rejects the api key', async () => {
    getQueryApiKey.mockResolvedValue({
      retCode: 10003,
      retMsg: 'API key is invalid.',
    });
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).rejects.toThrow(
      'Failed to connect to Bybit: API key is invalid. (10003)',
    );
  });

  it('fails module init when the request fails', async () => {
    const error = new Error('network error');
    getQueryApiKey.mockRejectedValue(error);
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).rejects.toBe(error);
  });

  describe('getPrice', () => {
    const context = createContext();

    it('returns the last spot price of the symbol', async () => {
      getTickers.mockResolvedValue(
        createTickersResponse([{ symbol: 'BTCUSDT', lastPrice: '97543.21' }]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(getTickers).toHaveBeenCalledWith({
        category: 'spot',
        symbol: 'BTCUSDT',
      });
      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(9754321000000);
      expect(result.value.toString()).toBe('97543.21');
    });

    it('fails when bybit returns an error code', async () => {
      getTickers.mockResolvedValue({
        retCode: 10001,
        retMsg: 'Not supported symbols',
        result: { category: '', list: [] },
      });
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'UNKNOWN');

      expect(result.exception.message).toBe(
        'Failed to get UNKNOWN price from Bybit: Not supported symbols (10001)',
      );
      expect(failure(result).retriable).toBe(false);
    });

    it('marks a server error returned with HTTP 200 as retriable', async () => {
      getTickers.mockResolvedValue({
        retCode: 10016,
        retMsg: 'Server error.',
        result: { category: '', list: [] },
      });
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      const exception = failure(result);
      expect(exception.message).toBe(
        'Failed to get BTCUSDT price from Bybit: Server error. (10016)',
      );
      expect(exception.status).toBe(200);
      expect(exception.code).toBe(10016);
      expect(exception.retriable).toBe(true);
    });

    it('fails when the symbol is not in the response', async () => {
      getTickers.mockResolvedValue(createTickersResponse([]));
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(result.exception.message).toBe(
        'Ticker BTCUSDT not found on Bybit',
      );
      expect(failure(result).retriable).toBe(false);
    });

    it('fails when the price is not a number', async () => {
      getTickers.mockResolvedValue(
        createTickersResponse([{ symbol: 'BTCUSDT', lastPrice: '' }]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(result.exception.message).toBe(
        'Invalid BTCUSDT price from Bybit: ',
      );
      expect(failure(result).retriable).toBe(false);
    });
  });

  describe('error classification', () => {
    const context = createContext();

    it.each<[number, number | undefined, boolean]>([
      [429, undefined, true],
      [500, undefined, true],
      [502, undefined, true],
      [503, undefined, true],
      [504, undefined, true],
      [403, 10006, true],
      [403, 10005, false],
      [400, undefined, false],
      [401, undefined, false],
      [404, undefined, false],
    ])(
      'maps HTTP %i with retCode %p to retriable %p',
      async (status, retCode, retriable) => {
        getTickers.mockRejectedValue(httpFailure(status, retCode));
        const service = new BybitService(createConfig());

        const result = await service.getPrice(context, 'BTCUSDT');

        const exception = failure(result);
        expect(exception).toBeInstanceOf(BybitError);
        expect(exception.status).toBe(status);
        expect(exception.code).toBe(retCode);
        expect(exception.retriable).toBe(retriable);
        expect(exception.message).toBe(
          `Failed to get BTCUSDT price from Bybit: HTTP ${status}${
            retCode === undefined ? '' : ` (Too many visits ${retCode})`
          }`,
        );
      },
    );

    it('wraps a transport failure as retriable and keeps it as the cause', async () => {
      const error = Object.assign(new Error('timeout of 10000ms exceeded'), {
        code: 'ECONNABORTED',
        request: {},
      });
      getTickers.mockRejectedValue(error);
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      const exception = failure(result);
      expect(exception.message).toBe(
        'Failed to get BTCUSDT price from Bybit: timeout of 10000ms exceeded',
      );
      expect(exception.retriable).toBe(true);
      expect(exception.cause).toBe(error);
    });

    it('does not retry a request setup failure thrown as a string', async () => {
      getTickers.mockRejectedValue('No base URL found for region');
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      const exception = failure(result);
      expect(exception.message).toBe(
        'Failed to get BTCUSDT price from Bybit: No base URL found for region',
      );
      expect(exception.retriable).toBe(false);
    });
  });

  describe('getPositions', () => {
    const context = createContext();

    it('sums coin quantities across the four accounts', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          {
            accountType: 'FundingAccount',
            totalEquity: '1000.5',
            coinDetail: [{ coin: 'BTC', equity: '0.5' }],
          },
          {
            accountType: 'UnifiedTradingAccount',
            totalEquity: '2000',
            coinDetail: [{ coin: 'BTC', equity: '1.5' }],
          },
          {
            accountType: 'Earn',
            totalEquity: '300',
            coinDetail: [{ coin: 'ETH', equity: '2' }],
          },
          {
            accountType: 'CopyTrading',
            totalEquity: '150',
            coinDetail: [{ coin: 'BTC', equity: '0.25' }],
          },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPositions(context);

      expect(getAssetOverview).toHaveBeenCalledWith({
        valuationCurrency: 'USD',
      });
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([
        { coin: 'BTC', quantity: '2.25' },
        { coin: 'ETH', quantity: '2' },
      ]);
    });

    it('returns positions sorted by coin name', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          {
            accountType: 'FundingAccount',
            totalEquity: '1000.5',
            coinDetail: [
              { coin: 'ETH', equity: '2' },
              { coin: 'BTC', equity: '0.5' },
            ],
          },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPositions(context);

      expect(result.value?.map((p) => p.coin)).toEqual(['BTC', 'ETH']);
    });

    it('returns an empty list when the accounts have no coins', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          { accountType: 'FundingAccount', totalEquity: '0' },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPositions(context);

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([]);
    });

    it('returns the bybit error', async () => {
      getAssetOverview.mockResolvedValue({
        retCode: 10001,
        retMsg: 'invalid',
      });
      const service = new BybitService(createConfig());

      const result = await service.getPositions(context);

      expect(result.isExceptional()).toBe(true);
    });
  });

  describe('getBalance', () => {
    const context = createContext();

    it('sums funding, trading, earn and copy trading accounts', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          {
            accountType: 'FundingAccount',
            totalEquity: '1000.5',
            coinDetail: [{ coin: 'USDT', equity: '1000.5' }],
          },
          {
            accountType: 'UnifiedTradingAccount',
            totalEquity: '2000',
            categories: [
              {
                category: 'crypto',
                equity: '2000',
                coinDetail: [{ coin: 'BTC', equity: '0.02' }],
              },
            ],
          },
          {
            accountType: 'Earn',
            totalEquity: '300',
            categories: [
              {
                category: 'Easy Earn',
                equity: '300',
                coinDetail: [{ coin: 'USDT', equity: '300' }],
              },
            ],
          },
          {
            accountType: 'CopyTrading',
            totalEquity: '150',
            categories: [
              {
                category: 'Copy Trading Classic',
                equity: '100',
                coinDetail: [{ coin: 'USDT', equity: '100' }],
              },
              {
                category: 'Copy Trading Pro',
                equity: '50',
                coinDetail: [{ coin: 'USDT', equity: '50' }],
              },
            ],
          },
          {
            accountType: 'TradingBot',
            totalEquity: '999',
            coinDetail: [{ coin: 'USDT', equity: '999' }],
          },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(getAssetOverview).toHaveBeenCalledWith({
        valuationCurrency: 'USD',
      });
      expect(result.isSuccess()).toBe(true);
      expect(result.value.currency).toBe('USD');
      expect(result.value.total.minor).toBe(345050000000);
      expect(result.value.total.toString()).toBe('3450.5');
      expect(result.value.funding.equity.toString()).toBe('1000.5');
      expect(result.value.funding.coins).toHaveLength(1);
      expect(result.value.funding.coins[0]?.coin).toBe('USDT');
      expect(result.value.funding.coins[0]?.quantity).toBe('1000.5');
      expect(result.value.trading.equity.minor).toBe(200000000000);
      expect(result.value.trading.coins[0]?.quantity).toBe('0.02');
      expect(result.value.earn.equity.minor).toBe(30000000000);
      expect(result.value.earn.coins[0]?.quantity).toBe('300');
      expect(result.value.copyTrading.equity.minor).toBe(15000000000);
      expect(result.value.copyTrading.coins[0]?.quantity).toBe('150');
    });

    it('returns empty accounts that bybit did not report', async () => {
      getAssetOverview.mockResolvedValue(createOverviewResponse([]));
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(result.isSuccess()).toBe(true);
      expect(result.value.currency).toBe('USD');
      expect(result.value.total.toString()).toBe('0');
      expect(result.value.funding.equity.toString()).toBe('0');
      expect(result.value.funding.coins).toEqual([]);
      expect(result.value.trading.equity.toString()).toBe('0');
      expect(result.value.earn.equity.toString()).toBe('0');
      expect(result.value.copyTrading.equity.toString()).toBe('0');
    });

    it('fails when bybit returns an error code', async () => {
      getAssetOverview.mockResolvedValue({
        retCode: 10005,
        retMsg: 'Permission denied',
        result: { totalEquity: '', list: [] },
      });
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(result.exception.message).toBe(
        'Failed to get balance from Bybit: Permission denied (10005)',
      );
      expect(failure(result).retriable).toBe(false);
    });

    it('fails when an amount is not a number', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          { accountType: 'FundingAccount', totalEquity: 'abc', coinDetail: [] },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(result.exception.message).toBe('Invalid amount from Bybit: abc');
      expect(failure(result).retriable).toBe(false);
    });

    it('wraps an HTTP failure', async () => {
      getAssetOverview.mockRejectedValue(httpFailure(503));
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      const exception = failure(result);
      expect(exception.message).toBe(
        'Failed to get balance from Bybit: HTTP 503',
      );
      expect(exception.retriable).toBe(true);
    });
  });
});

function failure<T>(result: Result<T, Error>): BybitError {
  if (!result.isExceptional() || !(result.exception instanceof BybitError)) {
    throw new Error('Expected an exceptional result with BybitError');
  }

  return result.exception;
}

/** Даёт объект в той форме, в которой bybit-api бросает сбойный HTTP-ответ. */
function httpFailure(status: number, retCode?: number): unknown {
  return {
    code: status,
    message: 'HTTP failure',
    body:
      retCode === undefined
        ? 'gateway error'
        : { retCode, retMsg: 'Too many visits' },
    headers: {},
  };
}

function createOverviewResponse(
  list: Array<Partial<AssetOverviewAccountItemV5>>,
): unknown {
  return {
    retCode: 0,
    retMsg: 'Success',
    result: { totalEquity: '0', list },
  };
}

function createTickersResponse(
  list: Array<{ symbol: string; lastPrice: string }>,
): unknown {
  return {
    retCode: 0,
    retMsg: 'OK',
    result: { category: 'spot', list },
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

function createConfig(
  overrides: Partial<{ testnet: boolean; timeoutMs: number }> = {},
): ConfigService {
  const values: Record<string, unknown> = {
    'bybit.apiKey': 'api-key',
    'bybit.apiSecret': 'api-secret',
    'bybit.testnet': overrides.testnet,
    'bybit.timeoutMs': overrides.timeoutMs ?? 10_000,
  };

  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string, defaultValue?: unknown) => values[key] ?? defaultValue,
  } as unknown as ConfigService;
}
