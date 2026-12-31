import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { TInvestmentsError } from './t-investments.error';
import { TInvestRestApi } from './t-investments.rest-client';
import { TInvestmentsService } from './t-investments.service';

// Пакет @nestjs/config собран как ESM и не загружается в Jest.
jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

describe('TInvestmentsService', () => {
  const context = createContext();
  const now = new Date('2024-06-01T10:00:00.000Z');

  let findInstruments: jest.MockedFunction<
    TInvestRestApi['instrumentsServiceFindInstrument']
  >;
  let getInstrument: jest.MockedFunction<
    TInvestRestApi['instrumentsServiceGetInstrumentBy']
  >;
  let getLastPrices: jest.MockedFunction<
    TInvestRestApi['marketDataServiceGetLastPrices']
  >;
  let getClosePrices: jest.MockedFunction<
    TInvestRestApi['marketDataServiceGetClosePrices']
  >;
  let getBond: jest.MockedFunction<TInvestRestApi['instrumentsServiceBondBy']>;
  let getAccounts: jest.MockedFunction<
    TInvestRestApi['usersServiceGetAccounts']
  >;
  let getPortfolioRequest: jest.MockedFunction<
    TInvestRestApi['operationsServiceGetPortfolio']
  >;
  let getMoneyPositionsRequest: jest.MockedFunction<
    TInvestRestApi['operationsServiceGetPositions']
  >;
  let getInfo: jest.MockedFunction<TInvestRestApi['usersServiceGetInfo']>;
  let rest: TInvestRestApi;
  let service: TInvestmentsService;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    findInstruments = jest.fn();
    getInstrument = jest.fn();
    getLastPrices = jest.fn();
    getClosePrices = jest.fn();
    getBond = jest.fn();
    getAccounts = jest.fn();
    getPortfolioRequest = jest.fn();
    getMoneyPositionsRequest = jest.fn();
    getInfo = jest.fn();
    rest = {
      instrumentsServiceFindInstrument: findInstruments,
      instrumentsServiceGetInstrumentBy: getInstrument,
      instrumentsServiceBondBy: getBond,
      marketDataServiceGetLastPrices: getLastPrices,
      marketDataServiceGetClosePrices: getClosePrices,
      usersServiceGetInfo: getInfo,
      usersServiceGetAccounts: getAccounts,
      operationsServiceGetPortfolio: getPortfolioRequest,
      operationsServiceGetPositions: getMoneyPositionsRequest,
    };
    service = new TInvestmentsService(rest, createConfig());
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('access check', () => {
    it('checks the access token on module init', async () => {
      getInfo.mockResolvedValue({ subject: {} });

      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(getInfo).toHaveBeenCalledWith({});
    });

    it('fails module init when the token is rejected', async () => {
      getInfo.mockRejectedValue(
        new Error(
          '{"code":16,"message":"authentication token is missing or invalid","description":"40003"}',
        ),
      );

      await expect(service.onModuleInit()).rejects.toMatchObject({
        message:
          'Failed to check the access token: authentication token is missing or invalid',
        code: 16,
        retriable: false,
      });
    });
  });

  describe('findInstruments', () => {
    it('searches by the query and keeps what is known about the instruments', async () => {
      findInstruments.mockResolvedValue({
        instruments: [
          {
            figi: 'BBG004730N88',
            ticker: 'SBER',
            name: 'Сбербанк',
            classCode: 'TQBR',
            instrumentType: 'Share',
            instrumentKind: 'INSTRUMENT_TYPE_SHARE',
            apiTradeAvailableFlag: true,
          },
        ],
      });

      const result = await service.findInstruments(context, 'SBER');

      expect(findInstruments).toHaveBeenCalledWith({
        query: 'SBER',
      });
      expect(result.value).toEqual([
        {
          figi: 'BBG004730N88',
          ticker: 'SBER',
          name: 'Сбербанк',
          type: 'INSTRUMENT_TYPE_SHARE',
          classCode: 'TQBR',
          tradable: true,
        },
      ]);
    });

    it('returns an empty list when nothing is found', async () => {
      findInstruments.mockResolvedValue({});

      const result = await service.findInstruments(context, 'NOTHING');

      expect(result.value).toEqual([]);
    });

    it('skips instruments without a figi', async () => {
      findInstruments.mockResolvedValue({
        instruments: [{ ticker: 'SBER' }, { figi: 'BBG2', ticker: 'SBERP' }],
      });

      const result = await service.findInstruments(context, 'SBER');

      expect(result.value).toEqual([
        {
          figi: 'BBG2',
          ticker: 'SBERP',
          name: '',
          type: 'INSTRUMENT_TYPE_UNSPECIFIED',
          classCode: '',
          tradable: false,
        },
      ]);
    });

    it('fails on a response of an unexpected shape', async () => {
      findInstruments.mockResolvedValue({
        instruments: 'SBER',
      });

      const result = await service.findInstruments(context, 'SBER');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to the search',
      );
    });
  });

  describe('findInstrument', () => {
    it('requests the instrument by ticker and trading mode', async () => {
      getInstrument.mockResolvedValue({
        instrument: {
          figi: 'BBG004730N88',
          ticker: 'SBER',
          name: 'Сбербанк',
          classCode: 'TQBR',
          currency: 'rub',
          exchange: 'MOEX',
          instrumentKind: 'INSTRUMENT_TYPE_SHARE',
          apiTradeAvailableFlag: true,
        },
      });

      const result = await service.findInstrument(context, 'SBER', 'TQBR');

      expect(getInstrument).toHaveBeenCalledWith({
        idType: 'INSTRUMENT_ID_TYPE_TICKER',
        classCode: 'TQBR',
        id: 'SBER',
      });
      expect(result.value).toMatchObject({
        figi: 'BBG004730N88',
        classCode: 'TQBR',
        tradable: true,
        currency: 'rub',
      });
    });

    it('returns undefined when the trading mode has no such ticker', async () => {
      getInstrument.mockRejectedValue(
        new Error(
          '{"code":5,"message":"Instrument not found","description":"50002"}',
        ),
      );

      const result = await service.findInstrument(context, 'AAPL', 'TQBR');

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBeUndefined();
    });

    it('fails on any other error', async () => {
      getInstrument.mockRejectedValue(new TypeError('fetch failed'));

      const result = await service.findInstrument(context, 'AAPL', 'TQBR');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toMatchObject({ retriable: true });
    });
  });

  describe('getInstrument', () => {
    it('requests the instrument by its figi and reads the currency', async () => {
      getInstrument.mockResolvedValue({
        instrument: {
          figi: 'BBG004730N88',
          ticker: 'SBER',
          name: 'Сбербанк',
          currency: 'rub',
          exchange: 'MOEX',
          classCode: 'TQBR',
          instrumentKind: 'INSTRUMENT_TYPE_SHARE',
          apiTradeAvailableFlag: true,
        },
      });

      const result = await service.getInstrument(context, 'BBG004730N88');

      expect(getInstrument).toHaveBeenCalledWith({
        idType: 'INSTRUMENT_ID_TYPE_FIGI',
        classCode: '',
        id: 'BBG004730N88',
      });
      expect(result.value).toEqual({
        figi: 'BBG004730N88',
        ticker: 'SBER',
        name: 'Сбербанк',
        type: 'INSTRUMENT_TYPE_SHARE',
        classCode: 'TQBR',
        tradable: true,
        currency: 'rub',
        exchange: 'MOEX',
      });
    });

    it('fails when the response has no instrument', async () => {
      getInstrument.mockResolvedValue({});

      const result = await service.getInstrument(context, 'BBG004730N88');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to the request of BBG004730N88',
      );
    });
  });

  describe('getLastPrices', () => {
    it('reads the quotations as decimal strings', async () => {
      getLastPrices.mockResolvedValue({
        lastPrices: [
          {
            figi: 'BBG004730N88',
            price: { units: '285', nano: 500000000 },
            time: '2024-06-01T10:00:00.000Z',
          },
          {
            figi: 'TCS009029540',
            price: { units: '12', nano: 0 },
            time: '2024-06-01T10:00:00.000Z',
          },
        ],
      });

      const result = await service.getLastPrices(context, [
        'BBG004730N88',
        'TCS009029540',
      ]);

      expect(getLastPrices).toHaveBeenCalledWith({
        instrumentId: ['BBG004730N88', 'TCS009029540'],
      });
      expect(result.value).toEqual([
        { figi: 'BBG004730N88', price: '285.5', time: now },
        { figi: 'TCS009029540', price: '12', time: now },
      ]);
    });

    it('skips the prices without a quotation', async () => {
      getLastPrices.mockResolvedValue({
        lastPrices: [
          { figi: 'BBG004730N88' },
          {
            figi: 'TCS009029540',
            price: { units: '1', nano: 250000000 },
            time: '2024-06-01T10:00:00.000Z',
          },
        ],
      });

      const result = await service.getLastPrices(context, ['BBG004730N88']);

      expect(result.value).toEqual([
        { figi: 'TCS009029540', price: '1.25', time: now },
      ]);
    });

    it('returns an empty list when there are no prices', async () => {
      getLastPrices.mockResolvedValue({});

      const result = await service.getLastPrices(context, ['BBG004730N88']);

      expect(result.value).toEqual([]);
    });
  });

  describe('getAccounts', () => {
    it('reads the accounts with id, name and type', async () => {
      getAccounts.mockResolvedValue({
        accounts: [
          {
            id: 'acc-1',
            name: 'Основной',
            type: 'TINKOFF',
            openedDate: '2024',
          },
          { id: 'acc-2' },
        ],
      });

      const result = await service.getAccounts(context);

      expect(getAccounts).toHaveBeenCalledWith({});
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([
        { id: 'acc-1', name: 'Основной', type: 'TINKOFF' },
        { id: 'acc-2', name: '', type: '' },
      ]);
    });

    it('fails on a response of an unexpected shape', async () => {
      getAccounts.mockResolvedValue(null);

      const result = await service.getAccounts(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to the accounts',
      );
    });

    it('returns the t-invest error', async () => {
      getAccounts.mockRejectedValue(new Error('denied'));

      const result = await service.getAccounts(context);

      expect(result.isExceptional()).toBe(true);
    });
  });

  describe('getPortfolio', () => {
    it('reads instrument positions by the account id', async () => {
      getPortfolioRequest.mockResolvedValue({
        positions: [
          {
            figi: 'BBG004730N88',
            instrumentKind: 'INSTRUMENT_TYPE_SHARE',
            quantity: { units: '10', nano: 500000000 },
          },
          { figi: 'BBG00R4XKV58', quantity: { units: '3' } },
          {},
        ],
      });

      const result = await service.getPortfolio(context, 'acc-1');

      expect(getPortfolioRequest).toHaveBeenCalledWith({ accountId: 'acc-1' });
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([
        { figi: 'BBG004730N88', quantity: '10.5' },
        { figi: 'BBG00R4XKV58', quantity: '3' },
      ]);
    });

    it('fails on a response of an unexpected shape', async () => {
      getPortfolioRequest.mockResolvedValue(null);

      const result = await service.getPortfolio(context, 'acc-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to the portfolio',
      );
    });
  });

  describe('getMoneyPositions', () => {
    it('sums available and blocked money per currency', async () => {
      getMoneyPositionsRequest.mockResolvedValue({
        money: [
          {
            currency: 'rub',
            availableValue: { units: '1000', nano: 0 },
            blockedValue: { units: '50', nano: 500000000 },
          },
          {
            currency: 'usd',
            availableValue: { units: '10' },
          },
        ],
      });

      const result = await service.getMoneyPositions(context, 'acc-1');

      expect(getMoneyPositionsRequest).toHaveBeenCalledWith({
        accountId: 'acc-1',
      });
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual([
        { currency: 'rub', quantity: '1050.5' },
        { currency: 'usd', quantity: '10' },
      ]);
    });

    it('fails on a response of an unexpected shape', async () => {
      getMoneyPositionsRequest.mockResolvedValue(null);

      const result = await service.getMoneyPositions(context, 'acc-1');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to the money positions',
      );
    });
  });

  describe('getClosePrices', () => {
    it('requests the close prices by figi', async () => {
      getClosePrices.mockResolvedValue({
        closePrices: [
          {
            figi: 'BBG004730N88',
            price: { units: '285', nano: 500000000 },
            time: '2024-06-01T10:00:00.000Z',
          },
        ],
      });

      const result = await service.getClosePrices(context, ['BBG004730N88']);

      expect(getClosePrices).toHaveBeenCalledWith({
        instruments: [{ instrumentId: 'BBG004730N88' }],
      });
      expect(result.value).toEqual([
        { figi: 'BBG004730N88', price: '285.5', time: now },
      ]);
    });
    it('fails on a response of an unexpected shape', async () => {
      getClosePrices.mockResolvedValue(null);

      const result = await service.getClosePrices(context, ['BBG004730N88']);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to get the close prices',
      );
    });
  });

  describe('errors', () => {
    it('converts an error response into an error with its code', async () => {
      getLastPrices.mockRejectedValue(
        new Error(
          '{"code":3,"message":"instrument is invalid","description":30001}',
        ),
      );

      const result = await service.getLastPrices(context, ['BBG']);

      expect(result.exception).toBeInstanceOf(TInvestmentsError);
      expect(result.exception).toMatchObject({
        message: 'Failed to get the last prices: instrument is invalid',
        code: 3,
        retriable: false,
      });
    });

    it('marks a rate limit as retriable', async () => {
      getLastPrices.mockRejectedValue(
        new Error('{"code":8,"message":"too many requests"}'),
      );

      const result = await service.getLastPrices(context, ['BBG']);

      expect(result.exception).toMatchObject({ code: 8, retriable: true });
    });

    it('marks a transport failure as retriable', async () => {
      getLastPrices.mockRejectedValue(new TypeError('fetch failed'));

      const result = await service.getLastPrices(context, ['BBG']);

      expect(result.exception).toMatchObject({
        message: 'Failed to get the last prices: fetch failed',
        retriable: true,
      });
    });

    it('keeps the original error as the cause', async () => {
      const failure = new Error('{"code":3,"message":"instrument is invalid"}');
      getLastPrices.mockRejectedValue(failure);

      const result = await service.getLastPrices(context, ['BBG']);

      expect((result.exception as TInvestmentsError).cause).toBe(failure);
    });

    it('gives up waiting after the timeout', async () => {
      jest.useFakeTimers();
      findInstruments.mockReturnValue(new Promise(() => undefined));

      const pending = service.findInstruments(context, 'SBER');
      await jest.advanceTimersByTimeAsync(10_000);

      const result = await pending;
      expect(result.exception).toMatchObject({
        message: 'Failed to find instruments: no response within 10000 ms',
        retriable: true,
      });
    });

    it('takes the timeout from config', async () => {
      jest.useFakeTimers();
      const configured = new TInvestmentsService(
        rest,
        createConfig({ timeoutMs: 5000 }),
      );
      findInstruments.mockReturnValue(new Promise(() => undefined));

      let settled = false;
      const pending = configured
        .findInstruments(context, 'SBER')
        .then((outcome) => {
          settled = true;
          return outcome;
        });
      await jest.advanceTimersByTimeAsync(4_999);
      expect(settled).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      const result = await pending;
      expect(result.exception).toMatchObject({
        message: 'Failed to find instruments: no response within 5000 ms',
        retriable: true,
      });
    });
  });

  describe('getBond', () => {
    it('requests the bond by figi and reads its currency and nominal', async () => {
      getBond.mockResolvedValue({
        instrument: {
          figi: 'BBG00R4XKV58',
          ticker: 'RU000A10FJS0',
          name: 'Облачные технологии 001P-01',
          classCode: 'TQCB',
          instrumentKind: 'INSTRUMENT_TYPE_BOND',
          currency: 'rub',
          nominal: { currency: 'rub', units: '1000', nano: 0 },
        },
      });

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(getBond).toHaveBeenCalledWith({
        idType: 'INSTRUMENT_ID_TYPE_FIGI',
        classCode: '',
        id: 'BBG00R4XKV58',
      });
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual({
        instrument: {
          figi: 'BBG00R4XKV58',
          ticker: 'RU000A10FJS0',
          name: 'Облачные технологии 001P-01',
          type: 'INSTRUMENT_TYPE_BOND',
          classCode: 'TQCB',
          tradable: false,
          currency: 'rub',
          exchange: '',
        },
        nominal: { currency: 'rub', value: '1000' },
      });
    });

    it('reads a fractional nominal', async () => {
      getBond.mockResolvedValue({
        instrument: {
          figi: 'BBG00R4XKV58',
          ticker: 'RU000A10FJS0',
          classCode: 'TQCB',
          instrumentKind: 'INSTRUMENT_TYPE_BOND',
          currency: 'rub',
          nominal: { currency: 'rub', units: '1000', nano: 500000000 },
        },
      });

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(result.value?.nominal).toEqual({
        currency: 'rub',
        value: '1000.5',
      });
    });

    it('fails when the response has no bond', async () => {
      getBond.mockResolvedValue({});

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Unexpected response of T-Invest API to get the bond BBG00R4XKV58',
      );
    });

    it('fails when the bond has no nominal', async () => {
      getBond.mockResolvedValue({
        instrument: {
          figi: 'BBG00R4XKV58',
          ticker: 'RU000A10FJS0',
          classCode: 'TQCB',
          instrumentKind: 'INSTRUMENT_TYPE_BOND',
          currency: 'rub',
        },
      });

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe('Bond BBG00R4XKV58 has no nominal');
    });

    it('fails when the nominal has no currency', async () => {
      getBond.mockResolvedValue({
        instrument: {
          figi: 'BBG00R4XKV58',
          ticker: 'RU000A10FJS0',
          classCode: 'TQCB',
          instrumentKind: 'INSTRUMENT_TYPE_BOND',
          currency: 'rub',
          nominal: { units: '1000', nano: 0 },
        },
      });

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Bond BBG00R4XKV58 has no nominal currency',
      );
    });

    it('returns the T-Invest error', async () => {
      getBond.mockRejectedValue(
        new Error('{"code":30001,"message":"unknown instrument"}'),
      );

      const result = await service.getBond(context, 'BBG00R4XKV58');

      expect(result.isExceptional()).toBe(true);
    });
  });
});

function createConfig(
  overrides: Partial<{ timeoutMs: number }> = {},
): ConfigService {
  const values: Record<string, unknown> = {
    'tinvest.timeoutMs': overrides.timeoutMs ?? 10_000,
  };

  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string, defaultValue?: unknown) => values[key] ?? defaultValue,
  } as unknown as ConfigService;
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
