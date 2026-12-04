import { ConfigService } from '@nestjs/config';
import { AssetOverviewAccountItemV5, RestClientV5 } from 'bybit-api';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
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

  it('creates the client with the api key from config', () => {
    new BybitService(createConfig({ testnet: true }));

    expect(RestClient).toHaveBeenCalledWith({
      key: 'api-key',
      secret: 'api-secret',
      testnet: true,
    });
  });

  it('uses the live environment when testnet is not configured', () => {
    new BybitService(createConfig());

    expect(RestClient).toHaveBeenCalledWith(
      expect.objectContaining({ testnet: false }),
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
      expect(result.value.minor).toBe(9754321);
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

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Failed to get UNKNOWN price from Bybit: Not supported symbols (10001)',
      );
    });

    it('fails when the symbol is not in the response', async () => {
      getTickers.mockResolvedValue(createTickersResponse([]));
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Ticker BTCUSDT not found on Bybit',
      );
    });

    it('fails when the price is not a number', async () => {
      getTickers.mockResolvedValue(
        createTickersResponse([{ symbol: 'BTCUSDT', lastPrice: '' }]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Invalid BTCUSDT price from Bybit: ',
      );
    });

    it('returns the request error', async () => {
      const error = new Error('network error');
      getTickers.mockRejectedValue(error);
      const service = new BybitService(createConfig());

      const result = await service.getPrice(context, 'BTCUSDT');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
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
      expect(result.value.total.minor).toBe(345050);
      expect(result.value.total.toString()).toBe('3450.5');
      expect(result.value.funding.equity.toString()).toBe('1000.5');
      expect(result.value.funding.coins).toHaveLength(1);
      expect(result.value.funding.coins[0]?.coin).toBe('USDT');
      expect(result.value.funding.coins[0]?.equity.toString()).toBe('1000.5');
      expect(result.value.trading.equity.minor).toBe(200000);
      expect(result.value.trading.coins[0]?.equity.minor).toBe(2);
      expect(result.value.earn.equity.minor).toBe(30000);
      expect(result.value.copyTrading.equity.minor).toBe(15000);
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

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Failed to get balance from Bybit: Permission denied (10005)',
      );
    });

    it('fails when an amount is not a number', async () => {
      getAssetOverview.mockResolvedValue(
        createOverviewResponse([
          { accountType: 'FundingAccount', totalEquity: 'abc', coinDetail: [] },
        ]),
      );
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe('Invalid amount from Bybit: abc');
    });

    it('returns the request error', async () => {
      const error = new Error('network error');
      getAssetOverview.mockRejectedValue(error);
      const service = new BybitService(createConfig());

      const result = await service.getBalance(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });
  });
});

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
  overrides: Partial<{ testnet: boolean }> = {},
): ConfigService {
  const values: Record<string, unknown> = {
    'bybit.apiKey': 'api-key',
    'bybit.apiSecret': 'api-secret',
    'bybit.testnet': overrides.testnet,
  };

  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string, defaultValue?: unknown) => values[key] ?? defaultValue,
  } as unknown as ConfigService;
}
