import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  ITInvestmentsService,
  TInvestmentsInstrument,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsPositionSource } from './t-investments-position-source';

describe('TInvestmentsPositionSource', () => {
  const context = createContext();
  const btcInstrument: TInvestmentsInstrument = {
    figi: 'BBG004730N88',
    ticker: 'SBER',
    name: 'Сбербанк',
    type: 'INSTRUMENT_TYPE_SHARE',
    classCode: 'TQBR',
    tradable: true,
    currency: 'rub',
    exchange: 'MOEX',
  };
  const bondInstrument: TInvestmentsInstrument = {
    ...btcInstrument,
    figi: 'BBG00R4XKV58',
    ticker: 'RU000A10FJS0',
    name: 'Облачные технологии 001P-01',
    type: 'INSTRUMENT_TYPE_BOND',
  };
  const goldInstrument: TInvestmentsInstrument = {
    ...btcInstrument,
    figi: 'BBG000000GOLD',
    ticker: 'GLDRUB_TOM',
    name: 'Золото',
    type: 'INSTRUMENT_TYPE_CURRENCY',
  };
  const euroInstrument: TInvestmentsInstrument = {
    ...btcInstrument,
    figi: 'BBG0013HGFT6',
    ticker: 'EUR000UTSTOM',
    name: 'Евро',
    type: 'INSTRUMENT_TYPE_CURRENCY',
  };

  let getPortfolio: jest.MockedFunction<ITInvestmentsService['getPortfolio']>;
  let getMoneyPositions: jest.MockedFunction<
    ITInvestmentsService['getMoneyPositions']
  >;
  let getInstrument: jest.MockedFunction<ITInvestmentsService['getInstrument']>;
  let source: TInvestmentsPositionSource;

  beforeEach(() => {
    getPortfolio = jest.fn().mockResolvedValue(Result.success([]));
    getMoneyPositions = jest
      .fn()
      .mockResolvedValue(
        Result.success([{ currency: 'rub', quantity: '1050.5' }]),
      );
    getInstrument = jest.fn().mockResolvedValue(Result.success(btcInstrument));
    source = new TInvestmentsPositionSource({
      getPortfolio,
      getMoneyPositions,
      getInstrument,
    } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is named tintvest', () => {
    expect(source.name).toBe('tinvest');
  });

  it('maps instrument positions through figi to tickers', async () => {
    getPortfolio.mockResolvedValue(
      Result.success([{ figi: btcInstrument.figi, quantity: '10' }]),
    );

    const result = await source.positions(context, 'acc-1');

    expect(getPortfolio).toHaveBeenCalledWith(context, 'acc-1');
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual([
      { name: 'Сбербанк', slug: 'sber', type: 'stock', quantity: '10' },
      { name: 'rub', slug: 'rub', type: 'cash', quantity: '1050.5' },
    ]);
  });

  it('maps bonds to the bond type by their ISIN ticker', async () => {
    getPortfolio.mockResolvedValue(
      Result.success([{ figi: bondInstrument.figi, quantity: '5' }]),
    );
    getInstrument.mockResolvedValue(Result.success(bondInstrument));

    const result = await source.positions(context, 'acc-1');

    expect(result.value).toEqual([
      {
        name: 'Облачные технологии 001P-01',
        slug: 'ru000a10fjs0',
        type: 'bond',
        quantity: '5',
      },
      { name: 'rub', slug: 'rub', type: 'cash', quantity: '1050.5' },
    ]);
  });

  it('skips currency positions of the portfolio but keeps the gold one', async () => {
    getPortfolio.mockResolvedValue(
      Result.success([
        { figi: euroInstrument.figi, quantity: '100' },
        { figi: goldInstrument.figi, quantity: '3' },
      ]),
    );
    getInstrument.mockImplementation((_context, figi) =>
      Promise.resolve(
        Result.success(
          figi === goldInstrument.figi ? goldInstrument : euroInstrument,
        ),
      ),
    );

    const result = await source.positions(context, 'acc-1');

    expect(result.value).toEqual([
      { name: 'Золото', slug: 'gldrub_tom', type: 'gold', quantity: '3' },
      { name: 'rub', slug: 'rub', type: 'cash', quantity: '1050.5' },
    ]);
  });

  it('appends money positions as cash assets', async () => {
    getMoneyPositions.mockResolvedValue(
      Result.success([
        { currency: 'rub', quantity: '1050.5' },
        { currency: 'usd', quantity: '10' },
      ]),
    );

    const result = await source.positions(context, 'acc-1');

    expect(result.value).toEqual([
      { name: 'rub', slug: 'rub', type: 'cash', quantity: '1050.5' },
      { name: 'usd', slug: 'usd', type: 'cash', quantity: '10' },
    ]);
  });

  it('fails the whole sync when an instrument lookup fails', async () => {
    getPortfolio.mockResolvedValue(
      Result.success([
        { figi: btcInstrument.figi, quantity: '10' },
        { figi: bondInstrument.figi, quantity: '5' },
      ]),
    );
    getInstrument
      .mockResolvedValueOnce(Result.success(btcInstrument))
      .mockResolvedValueOnce(Result.fail(new Error('lookup failed')));

    const result = await source.positions(context, 'acc-1');

    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe('lookup failed');
  });

  it('emits futures with their raw kind for the failed report', async () => {
    const futures: TInvestmentsInstrument = {
      ...btcInstrument,
      figi: 'BBG012345678',
      ticker: 'NGZ5',
      name: 'Фьючерс',
      type: 'INSTRUMENT_TYPE_FUTURES',
    };
    getPortfolio.mockResolvedValue(
      Result.success([{ figi: futures.figi, quantity: '4' }]),
    );
    getInstrument.mockResolvedValue(Result.success(futures));
    getMoneyPositions.mockResolvedValue(Result.success([]));

    const result = await source.positions(context, 'acc-1');

    expect(result.value).toEqual([
      expect.objectContaining({
        slug: 'ngz5',
        type: 'INSTRUMENT_TYPE_FUTURES',
        quantity: '4',
      }),
    ]);
  });

  it('fails when the account id is missing', async () => {
    const result = await source.positions(context, null);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe(
      'The tintvest source requires an account id',
    );
  });

  it('passes the portfolio error as is', async () => {
    const error = new Error('portfolio failed');
    getPortfolio.mockResolvedValue(Result.fail(error));

    const result = await source.positions(context, 'acc-1');

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('passes the money error as is', async () => {
    const error = new Error('money failed');
    getMoneyPositions.mockResolvedValue(Result.fail(error));

    const result = await source.positions(context, 'acc-1');

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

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
