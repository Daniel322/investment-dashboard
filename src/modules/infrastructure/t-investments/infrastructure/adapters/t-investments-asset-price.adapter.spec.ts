import { Logger } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import {
  ITInvestmentsService,
  TInvestmentsInstrument,
  TInvestmentsInstrumentShort,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsError } from '@infrastructure/t-investments/infrastructure/services/t-investments.error';
import { TInvestmentsAssetPriceAdapter } from './t-investments-asset-price.adapter';

describe('TInvestmentsAssetPriceAdapter', () => {
  const context = createContext();
  const now = new Date('2024-06-01T10:00:00.000Z');
  const RETRY_DELAY_MS = 1_000;

  // Идентификаторы и режимы торгов настоящие: взяты из ответов T-Invest API.
  const SBER: TInvestmentsInstrument = {
    figi: 'BBG004730N88',
    ticker: 'SBER',
    name: 'Сбербанк',
    type: 'INSTRUMENT_TYPE_SHARE',
    classCode: 'TQBR',
    tradable: true,
    currency: 'rub',
    exchange: 'MOEX',
  };
  const APPLE: TInvestmentsInstrument = {
    figi: 'BBG000B9XRY4',
    ticker: 'AAPL',
    name: 'Apple',
    type: 'INSTRUMENT_TYPE_SHARE',
    classCode: 'SPBXM',
    tradable: true,
    currency: 'usd',
    exchange: 'SPBXM',
  };
  const GOLD: TInvestmentsInstrument = {
    figi: 'BBG000VJ5YR4',
    ticker: 'GLDRUB_TOM',
    name: 'Золото',
    type: 'INSTRUMENT_TYPE_CURRENCY',
    classCode: 'CETS',
    tradable: true,
    currency: 'rub',
    exchange: 'MOEX',
  };
  const DOLLAR: TInvestmentsInstrument = {
    figi: 'BBG0013HGFT4',
    ticker: 'USD000UTSTOM',
    name: 'Доллар США',
    type: 'INSTRUMENT_TYPE_CURRENCY',
    classCode: 'CETS',
    tradable: true,
    currency: 'rub',
    exchange: 'MOEX',
  };
  const CORPORATE_BOND: TInvestmentsInstrument = {
    figi: 'BBG00R4XKV58',
    ticker: 'RU000A10FJS0',
    name: 'Облачные технологии 001P-01',
    type: 'INSTRUMENT_TYPE_BOND',
    classCode: 'TQCB',
    tradable: true,
    currency: '',
    exchange: 'MOEX',
  };
  const INSTRUMENTS = [SBER, APPLE, GOLD, DOLLAR, CORPORATE_BOND];
  const EURO: TInvestmentsInstrument = {
    figi: 'BBG0013HGFT6',
    ticker: 'EUR000UTSTOM',
    name: 'Евро',
    type: 'INSTRUMENT_TYPE_CURRENCY',
    classCode: 'CETS',
    tradable: true,
    currency: 'rub',
    exchange: 'MOEX',
  };
  const EURO_FALLBACK: TInvestmentsInstrument = {
    ...EURO,
    figi: 'BBG0013HGFT7',
    ticker: 'EUR_RUB__TOM',
  };

  /** Как нечёткий поиск отдаёт корпоративную облигацию: режим TQCB и четыре второстепенных. */
  const BOND_MODES: TInvestmentsInstrumentShort[] = [
    bondMode(CORPORATE_BOND, 'PSAU'),
    bondMode(CORPORATE_BOND, 'PSOB'),
    bondMode(CORPORATE_BOND, 'PTOB'),
    short(CORPORATE_BOND),
    bondMode(CORPORATE_BOND, 'OCBR'),
  ];

  /** Как нечёткий поиск отдаёт Сбербанк: шесть инструментов по числу режимов торгов. */
  const SBER_MODES: TInvestmentsInstrumentShort[] = [
    sberMode('TCS019029540', '37M'),
    sberMode('TCS704730N88', 'BEB'),
    sberMode('TCS009029540', 'SMAL'),
    short(SBER),
    sberMode('TCS109029540', 'SPEQ'),
    sberMode('TCS804730N88', 'RDL'),
  ];

  /** Фонд, недоступный для торгов через API: классического FIGI нет ни у одного режима. */
  const UNTRADABLE_FUND: TInvestmentsInstrumentShort[] = [
    fundMode('TCSM53201X50', 'PTEQ'),
    fundMode('TCS10A101X50', 'TQTF'),
    fundMode('TCSM75801X50', 'TQBR'),
    fundMode('TCS50A101X50', 'PTTF'),
  ];

  /** Нечёткий поиск по умолчанию: тикер в любом регистре среди известных инструментов. */
  const search = (query: string): TInvestmentsInstrumentShort[] =>
    INSTRUMENTS.filter((item) => item.ticker === query.toUpperCase()).map(
      short,
    );

  let lastPrices: Map<string, string>;
  let closePrices: Map<string, string>;
  let findInstrument: jest.MockedFunction<
    ITInvestmentsService['findInstrument']
  >;
  let findInstruments: jest.MockedFunction<
    ITInvestmentsService['findInstruments']
  >;
  let getInstrument: jest.MockedFunction<ITInvestmentsService['getInstrument']>;
  let getBond: jest.MockedFunction<ITInvestmentsService['getBond']>;
  let getLastPrices: jest.MockedFunction<ITInvestmentsService['getLastPrices']>;
  let getClosePrices: jest.MockedFunction<
    ITInvestmentsService['getClosePrices']
  >;
  let warn: jest.SpyInstance;
  let adapter: TInvestmentsAssetPriceAdapter;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    lastPrices = new Map(INSTRUMENTS.map((item) => [item.figi, '100']));
    closePrices = new Map();
    // Точный поиск по умолчанию: инструмент есть, если известен тикер в этом режиме торгов.
    findInstrument = jest
      .fn()
      .mockImplementation((_context: IContext, ticker: string, classCode) =>
        Promise.resolve(
          Result.success(
            INSTRUMENTS.find(
              (item) => item.ticker === ticker && item.classCode === classCode,
            ),
          ),
        ),
      );
    findInstruments = jest
      .fn()
      .mockImplementation((_context: IContext, query: string) =>
        Promise.resolve(Result.success(search(query))),
      );
    getInstrument = jest
      .fn()
      .mockImplementation((_context: IContext, figi: string) =>
        Promise.resolve(
          Result.success(
            INSTRUMENTS.find((item) => item.figi === figi) ?? APPLE,
          ),
        ),
      );
    // По умолчанию BondBy не нужен: вызывают только тесты облигаций.
    getBond = jest
      .fn()
      .mockResolvedValue(Result.fail(new Error('BondBy is not expected')));
    getLastPrices = jest
      .fn()
      .mockImplementation((_context: IContext, figis: readonly string[]) =>
        Promise.resolve(
          Result.success(
            figis.flatMap((figi) => {
              const price = lastPrices.get(figi);
              return price === undefined ? [] : [{ figi, price, time: now }];
            }),
          ),
        ),
      );
    getClosePrices = jest
      .fn()
      .mockImplementation((_context: IContext, figis: readonly string[]) =>
        Promise.resolve(
          Result.success(
            figis.flatMap((figi) => {
              const price = closePrices.get(figi);
              return price === undefined ? [] : [{ figi, price, time: now }];
            }),
          ),
        ),
      );
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    adapter = new TInvestmentsAssetPriceAdapter({
      findInstrument,
      findInstruments,
      getInstrument,
      getBond,
      getAccounts: jest.fn(),
      getPortfolio: jest.fn(),
      getMoneyPositions: jest.fn(),
      getLastPrices,
      getClosePrices,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** Убирает тикер с основных площадок, чтобы по нему пошёл запасной нечёткий поиск. */
  function leaveMainBoards(ticker: string): void {
    const lookup = findInstrument.getMockImplementation();
    findInstrument.mockImplementation(
      (_context: IContext, requested: string, classCode: string) =>
        requested === ticker || lookup === undefined
          ? Promise.resolve(Result.success(undefined))
          : lookup(_context, requested, classCode),
    );
  }

  it('serves stocks, gold, bonds and cash', () => {
    expect(adapter.assetTypes).toEqual([
      EAssetType.Stock,
      EAssetType.Gold,
      EAssetType.Bond,
      EAssetType.Cash,
    ]);
  });

  it('prices an instrument traded in dollars as is', async () => {
    const result = await adapter.getPrice(context, createAsset('aapl'));

    expect(findInstrument.mock.calls.map(([, ticker]) => ticker)).toEqual([
      'AAPL',
      'AAPL',
      'AAPL',
    ]);
    expect(findInstrument).toHaveBeenLastCalledWith(context, 'AAPL', 'SPBXM');
    expect(findInstruments).not.toHaveBeenCalled();
    expect(getInstrument).not.toHaveBeenCalled();
    // Спрошена только цена бумаги: курс доллара для неё не нужен
    expect(getLastPrices).toHaveBeenCalledTimes(1);
    expect(getLastPrices).toHaveBeenCalledWith(context, ['BBG000B9XRY4']);
    expect(getClosePrices).not.toHaveBeenCalled();
    expect(result.value.minor).toBe(10000000000);
    expect(warn).not.toHaveBeenCalled();
  });

  it('divides a ruble price by the dollar rate', async () => {
    lastPrices.set('BBG004730N88', '285.5');
    lastPrices.set('BBG0013HGFT4', '80');

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(findInstrument).toHaveBeenCalledWith(context, 'SBER', 'TQBR');
    expect(findInstrument).toHaveBeenCalledWith(
      context,
      'USD000UTSTOM',
      'CETS',
    );
    expect(getLastPrices).toHaveBeenCalledWith(context, ['BBG004730N88']);
    expect(getLastPrices).toHaveBeenCalledWith(context, ['BBG0013HGFT4']);
    // 285.5 / 80 = 3.56875: точность ведает Price, округления нет
    expect(result.value.toString()).toBe('3.56875');
    expect(result.value.minor).toBe(356875000);
  });

  it('prices gold by its ruble pair whatever the slug is', async () => {
    lastPrices.set('BBG000VJ5YR4', '8000');
    lastPrices.set('BBG0013HGFT4', '80');

    const result = await adapter.getPrice(
      context,
      createAsset('gold', EAssetType.Gold),
    );

    expect(findInstrument).toHaveBeenCalledWith(context, 'GLDRUB_TOM', 'CETS');
    expect(getLastPrices).toHaveBeenCalledWith(context, ['BBG000VJ5YR4']);
    expect(result.value.minor).toBe(10000000000);
  });

  describe('bonds', () => {
    const bond = createAsset('ru000a10fjs0', EAssetType.Bond);

    beforeEach(() => {
      // Точный поиск находит облигацию в основном режиме TQCB.
      findInstrument.mockImplementation((_context, ticker, classCode) =>
        Promise.resolve(
          Result.success(
            ticker === CORPORATE_BOND.ticker && classCode === 'TQCB'
              ? CORPORATE_BOND
              : undefined,
          ),
        ),
      );
      lastPrices.set('BBG00R4XKV58', '101.25');
      lastPrices.set('BBG0013HGFT4', '80');
    });

    it('multiplies the percent quote by the nominal and divides by the dollar rate', async () => {
      getBond.mockResolvedValue(
        Result.success({
          instrument: { ...CORPORATE_BOND, currency: 'rub' },
          nominal: { currency: 'rub', value: '1000' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      // 101.25 % × 1000 ₽ = 1012.5 ₽; 1012.5 / 80 = 12.65625
      expect(getBond).toHaveBeenCalledWith(context, 'BBG00R4XKV58');
      expect(result.value.toString()).toBe('12.65625');
      expect(result.value.minor).toBe(1265625000);
    });

    it('takes a dollar bond as is', async () => {
      getBond.mockResolvedValue(
        Result.success({
          instrument: {
            ...CORPORATE_BOND,
            currency: 'usd',
          },
          nominal: { currency: 'usd', value: '1000' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      // 101.25 % × 1000 $ = 1012.5 $ — курс доллара не нужен
      expect(getLastPrices).toHaveBeenCalledTimes(1);
      expect(result.value.minor).toBe(101250000000);
    });

    it('fails when the bond currency is empty', async () => {
      getBond.mockResolvedValue(
        Result.success({
          instrument: { ...CORPORATE_BOND, currency: '' },
          nominal: { currency: 'rub', value: '1000' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Currency  of RU000A10FJS0 is not supported',
      );
    });

    it('fails when the nominal is not positive', async () => {
      getBond.mockResolvedValue(
        Result.success({
          instrument: { ...CORPORATE_BOND, currency: 'rub' },
          nominal: { currency: 'rub', value: '0' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'The nominal 0 rub of RU000A10FJS0 is not positive',
      );
    });

    it('fails when the nominal currency differs from the bond currency', async () => {
      getBond.mockResolvedValue(
        Result.success({
          instrument: { ...CORPORATE_BOND, currency: 'rub' },
          nominal: { currency: 'usd', value: '1000' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'The nominal currency usd of RU000A10FJS0 differs from the bond currency RUB',
      );
    });

    it('repeats a failed BondBy request when the error is retriable', async () => {
      getBond
        .mockResolvedValueOnce(
          Result.fail(
            new TInvestmentsError('Failed to get the bond: too many requests', {
              code: 8,
              retriable: true,
            }),
          ),
        )
        .mockResolvedValue(
          Result.success({
            instrument: { ...CORPORATE_BOND, currency: 'rub' },
            nominal: { currency: 'rub', value: '1000' },
          }),
        );

      const pending = adapter.getPrice(context, bond);
      await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
      expect(getBond).toHaveBeenCalledTimes(1);

      const result = await finish(pending);

      expect(getBond).toHaveBeenCalledTimes(2);
      expect(result.value.minor).toBe(1265625000);
    });

    it('picks the corporate bond in TQCB out of five trading modes', async () => {
      leaveMainBoards('RU000A10FJS0');
      findInstruments.mockImplementation((_context, query) =>
        Promise.resolve(
          Result.success(query === 'RU000A10FJS0' ? BOND_MODES : search(query)),
        ),
      );
      getBond.mockResolvedValue(
        Result.success({
          instrument: { ...CORPORATE_BOND, currency: 'rub' },
          nominal: { currency: 'rub', value: '1000' },
        }),
      );

      const result = await adapter.getPrice(context, bond);

      // Основной режим TQCB с классическим FIGI выбран из пяти
      expect(getInstrument).toHaveBeenCalledWith(context, 'BBG00R4XKV58');
      expect(result.value.minor).toBe(1265625000);
    });
  });

  describe('cash', () => {
    beforeEach(() => {
      findInstrument.mockImplementation(
        (_context: IContext, ticker: string, classCode) =>
          Promise.resolve(
            Result.success(
              [DOLLAR, EURO, EURO_FALLBACK].find(
                (item) =>
                  item.ticker === ticker && item.classCode === classCode,
              ),
            ),
          ),
      );
      lastPrices.set('BBG0013HGFT4', '80');
      lastPrices.set('BBG0013HGFT6', '100');
      lastPrices.set('BBG0013HGFT7', '100');
    });

    it('returns one for a usd slug without any requests', async () => {
      const result = await adapter.getPrice(
        context,
        createAsset('usd', EAssetType.Cash),
      );

      expect(findInstrument).not.toHaveBeenCalled();
      expect(getLastPrices).not.toHaveBeenCalled();
      expect(result.value.minor).toBe(100000000);
    });

    it('divides one by the dollar rate for a rub slug', async () => {
      const result = await adapter.getPrice(
        context,
        createAsset('rub', EAssetType.Cash),
      );

      expect(findInstrument).toHaveBeenCalledWith(
        context,
        'USD000UTSTOM',
        'CETS',
      );
      // 1 / 80 = 0.0125
      expect(result.value.minor).toBe(1250000);
    });

    it('divides the euro rate by the dollar rate for a eur slug', async () => {
      const result = await adapter.getPrice(
        context,
        createAsset('eur', EAssetType.Cash),
      );

      expect(findInstrument).toHaveBeenCalledWith(
        context,
        'EUR000UTSTOM',
        'CETS',
      );
      // 100 / 80 = 1.25
      expect(result.value.minor).toBe(125000000);
    });

    it('asks for the euro and dollar rates once per run', async () => {
      await adapter.getPrice(context, createAsset('eur', EAssetType.Cash));
      await adapter.getPrice(context, createAsset('eur', EAssetType.Cash));

      expect(getLastPrices.mock.calls.map(([, figis]) => figis)).toEqual([
        ['BBG0013HGFT6'],
        ['BBG0013HGFT4'],
      ]);
    });

    it('falls back to the second euro ticker', async () => {
      findInstrument.mockImplementation((_context, ticker, classCode) =>
        Promise.resolve(
          Result.success(
            ticker === 'EUR_RUB__TOM' && classCode === 'CETS'
              ? EURO_FALLBACK
              : ticker === 'USD000UTSTOM' && classCode === 'CETS'
                ? DOLLAR
                : undefined,
          ),
        ),
      );

      const result = await adapter.getPrice(
        context,
        createAsset('eur', EAssetType.Cash),
      );

      expect(findInstrument).toHaveBeenCalledWith(
        context,
        'EUR000UTSTOM',
        'CETS',
      );
      expect(findInstrument).toHaveBeenCalledWith(
        context,
        'EUR_RUB__TOM',
        'CETS',
      );
      expect(result.value.minor).toBe(125000000);
    });

    it('fails on a slug the adapter does not serve', async () => {
      const result = await adapter.getPrice(
        context,
        createAsset('gbp', EAssetType.Cash),
      );

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Cash currency gbp is not served by T-Investments',
      );
      expect(findInstrument).not.toHaveBeenCalled();
    });

    it('accepts the currency slug in any case', async () => {
      const result = await adapter.getPrice(
        context,
        createAsset('RUB', EAssetType.Cash),
      );

      expect(findInstrument).toHaveBeenCalledWith(
        context,
        'USD000UTSTOM',
        'CETS',
      );
      expect(result.value.minor).toBe(1250000);
    });
  });

  it('takes the close price when there is no last price', async () => {
    lastPrices.delete('BBG004730N88');
    lastPrices.set('BBG0013HGFT4', '80');
    closePrices.set('BBG004730N88', '280');

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(getClosePrices).toHaveBeenCalledWith(context, ['BBG004730N88']);
    expect(result.value.minor).toBe(350000000);
  });

  it('fails when the instrument has no price at all', async () => {
    lastPrices.delete('BBG004730N88');

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(getClosePrices).toHaveBeenCalledWith(context, ['BBG004730N88']);
    expect(result.exception).toEqual(new AppError('No price for SBER'));
  });

  it('fails when the dollar rate is zero', async () => {
    lastPrices.set('BBG0013HGFT4', '0');

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(result.exception).toEqual(new AppError('USD rate is zero'));
  });

  /** Курс доллара запрашивается один раз на проход — на один контекст. */
  describe('dollar rate', () => {
    /** Запросы котировки доллара: [контекст, figi]. */
    function rateRequests(mock: {
      mock: { calls: Array<[IContext, readonly string[]]> };
    }): Array<[IContext, readonly string[]]> {
      return mock.mock.calls.filter(([, figis]) => figis.includes(DOLLAR.figi));
    }

    /** Рублёвые цены: Сбербанк 285.5 ₽ и золото 8000 ₽ при курсе 80 ₽ за доллар. */
    function setRublePrices(): void {
      lastPrices.set('BBG004730N88', '285.5');
      lastPrices.set('BBG000VJ5YR4', '8000');
      lastPrices.set('BBG0013HGFT4', '80');
    }

    it('asks for the rate once when a run prices several ruble instruments', async () => {
      setRublePrices();

      const sber = await adapter.getPrice(context, createAsset('sber'));
      const gold = await adapter.getPrice(
        context,
        createAsset('gold', EAssetType.Gold),
      );

      expect(getLastPrices.mock.calls.map(([, figis]) => figis)).toEqual([
        ['BBG004730N88'],
        ['BBG0013HGFT4'],
        ['BBG000VJ5YR4'],
      ]);
      // 285.5 / 80 = 3.56875 и 8000 / 80 = 100 — по одному курсу
      expect(sber.value.toString()).toBe('3.56875');
      expect(gold.value.toString()).toBe('100');
    });

    it('shares one rate request between concurrent calls of the same context', async () => {
      setRublePrices();

      const [sber, gold] = await Promise.all([
        adapter.getPrice(context, createAsset('sber')),
        adapter.getPrice(context, createAsset('gold', EAssetType.Gold)),
      ]);

      expect(getLastPrices).toHaveBeenCalledTimes(3);
      expect(rateRequests(getLastPrices)).toEqual([[context, [DOLLAR.figi]]]);
      expect(sber.value.toString()).toBe('3.56875');
      expect(gold.value.toString()).toBe('100');
    });

    it('asks for the rate again in a new context', async () => {
      setRublePrices();
      const nextRun = createContext();

      const first = await adapter.getPrice(context, createAsset('sber'));
      // Курс изменился между проходами
      lastPrices.set('BBG0013HGFT4', '90');
      const second = await adapter.getPrice(nextRun, createAsset('sber'));

      // 285.5 / 80 = 3.56875, 285.5 / 90 = 3.1722… (периодическая дробь)
      expect(first.value.toString()).toBe('3.56875');
      expect(second.value.toString()).toBe('3.1722222222222222222');
      expect(rateRequests(getLastPrices)).toEqual([
        [context, [DOLLAR.figi]],
        [nextRun, [DOLLAR.figi]],
      ]);
    });

    it('remembers a failed rate until the end of the run and asks again in the next one', async () => {
      setRublePrices();
      // У доллара нет ни последней цены, ни цены закрытия
      lastPrices.delete('BBG0013HGFT4');
      const nextRun = createContext();

      const sber = await adapter.getPrice(context, createAsset('sber'));
      const gold = await adapter.getPrice(
        context,
        createAsset('gold', EAssetType.Gold),
      );
      // Курс появился, но проход уже запомнил неудачу — она доживает до его конца
      lastPrices.set('BBG0013HGFT4', '80');
      const recovered = await adapter.getPrice(
        nextRun,
        createAsset('gold', EAssetType.Gold),
      );

      expect(sber.exception).toEqual(new AppError('No price for USD000UTSTOM'));
      // Тот же результат без нового запроса: упавший API не переспрашивается
      expect(gold.exception).toBe(sber.exception);
      expect(recovered.isSuccess()).toBe(true);
      expect(recovered.value.toString()).toBe('100');
      expect(rateRequests(getLastPrices)).toEqual([
        [context, [DOLLAR.figi]],
        [nextRun, [DOLLAR.figi]],
      ]);
      expect(rateRequests(getClosePrices)).toEqual([[context, [DOLLAR.figi]]]);
    });
  });

  describe('when the ticker is missing from the main boards', () => {
    it('searches, takes the main trading mode and warns about the others', async () => {
      leaveMainBoards('SBER');
      findInstruments.mockResolvedValue(Result.success(SBER_MODES));

      const result = await adapter.getPrice(context, createAsset('sber'));

      expect(findInstruments).toHaveBeenCalledWith(context, 'SBER');
      expect(getInstrument).toHaveBeenCalledWith(context, 'BBG004730N88');
      expect(getInstrument).not.toHaveBeenCalledWith(context, 'TCS019029540');
      expect(result.isSuccess()).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        '6 instruments match SBER; taking TQBR (BBG004730N88), others: ' +
          'SBER (TCS019029540, 37M, Сбербанк), SBER (TCS704730N88, BEB, Сбербанк), ' +
          'SBER (TCS009029540, SMAL, Сбербанк), SBER (TCS109029540, SPEQ, Сбербанк), ' +
          'SBER (TCS804730N88, RDL, Сбербанк)',
      );
    });

    it('prefers the main board when nothing is tradable through the API', async () => {
      leaveMainBoards('FUND');
      findInstruments.mockResolvedValue(Result.success(UNTRADABLE_FUND));

      const result = await adapter.getPrice(context, createAsset('fund'));

      expect(getInstrument).toHaveBeenCalledWith(context, 'TCSM75801X50');
      expect(result.isSuccess()).toBe(true);
    });

    it('prefers the classic FIGI when everything else is equal', async () => {
      leaveMainBoards('FUND');
      findInstruments.mockResolvedValue(
        Result.success([
          fundMode('TCS00A102EQ8', 'TQTF'),
          fundMode('BBG333333333', 'TQTF'),
        ]),
      );

      await adapter.getPrice(context, createAsset('fund'));

      expect(getInstrument).toHaveBeenCalledWith(context, 'BBG333333333');
    });

    it('ignores instruments of other types and other tickers', async () => {
      leaveMainBoards('SBER');
      findInstruments.mockResolvedValue(
        Result.success([
          {
            figi: 'TCS009029540',
            ticker: 'SBER',
            name: 'Сбербанк обл',
            type: 'INSTRUMENT_TYPE_BOND',
            classCode: 'TQCB',
            tradable: false,
          },
          short(SBER),
          {
            figi: 'BBG-SBERS',
            ticker: 'SBERS',
            name: 'Сбербанк др',
            type: 'INSTRUMENT_TYPE_SHARE',
            classCode: 'TQBR',
            tradable: false,
          },
        ]),
      );

      const result = await adapter.getPrice(context, createAsset('sber'));

      expect(getInstrument).toHaveBeenCalledWith(context, 'BBG004730N88');
      expect(getInstrument).not.toHaveBeenCalledWith(context, 'TCS009029540');
      expect(warn).not.toHaveBeenCalled();
      expect(result.isSuccess()).toBe(true);
    });

    it('fails when the search finds nothing', async () => {
      leaveMainBoards('SBER');
      findInstruments.mockResolvedValue(Result.success([]));

      const result = await adapter.getPrice(context, createAsset('sber'));

      expect(getInstrument).not.toHaveBeenCalled();
      expect(result.exception).toEqual(
        new AppError('Instrument SBER is not found'),
      );
    });

    it('does not run the slow search for a short ticker', async () => {
      leaveMainBoards('AB');

      const result = await adapter.getPrice(context, createAsset('ab'));

      expect(findInstruments).not.toHaveBeenCalled();
      expect(result.exception).toEqual(
        new AppError('Instrument AB is not found on TQBR, TQTF, SPBXM'),
      );
    });
  });

  it('fails for a currency it cannot convert', async () => {
    findInstrument.mockResolvedValue(
      Result.success({ ...SBER, currency: 'cny' }),
    );

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(getLastPrices).not.toHaveBeenCalled();
    expect(result.exception).toEqual(
      new AppError('Currency cny of SBER is not supported'),
    );
  });

  it('does not ask the API for an invalid slug', async () => {
    const result = await adapter.getPrice(context, createAsset('broken coin'));

    expect(findInstrument).not.toHaveBeenCalled();
    expect(result.exception).toEqual(new AppError('Invalid slug: broken coin'));
  });

  it('does not serve other asset types', async () => {
    const result = await adapter.getPrice(
      context,
      createAsset('btc', EAssetType.Crypto),
    );

    expect(findInstrument).not.toHaveBeenCalled();
    expect(result.exception).toEqual(
      new AppError(
        'Price of asset type "crypto" is not served by T-Investments',
      ),
    );
  });

  it('looks the instrument up once and reuses it afterwards', async () => {
    await adapter.getPrice(context, createAsset('aapl'));
    await adapter.getPrice(context, createAsset('aapl'));

    expect(findInstrument).toHaveBeenCalledTimes(3);
    expect(getLastPrices).toHaveBeenCalledTimes(2);
  });

  it('repeats a failed request when the error is retriable', async () => {
    findInstrument.mockResolvedValueOnce(
      Result.fail(
        new TInvestmentsError(
          'Failed to find the instrument: too many requests',
          {
            code: 8,
            retriable: true,
          },
        ),
      ),
    );

    const pending = adapter.getPrice(context, createAsset('sber'));
    await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(findInstrument).toHaveBeenCalledTimes(1);

    const result = await finish(pending);

    expect(findInstrument.mock.calls.map(([, ticker]) => ticker)).toEqual([
      'SBER',
      'SBER',
      'USD000UTSTOM',
    ]);
    // 100 рублей по курсу 100 — это один доллар
    expect(result.value.minor).toBe(100000000);
  });

  it('does not repeat the request when the error is not retriable', async () => {
    const error = new TInvestmentsError(
      'Failed to find the instrument: invalid',
      {
        code: 3,
        retriable: false,
      },
    );
    findInstrument.mockResolvedValueOnce(Result.fail(error));

    const result = await adapter.getPrice(context, createAsset('sber'));

    expect(findInstrument).toHaveBeenCalledTimes(1);
    expect(findInstruments).not.toHaveBeenCalled();
    expect(result.exception).toBe(error);
  });
});

/** Прокручивает все паузы повторов и ждёт завершения адаптера. */
async function finish<T>(pending: Promise<T>): Promise<T> {
  await jest.advanceTimersByTimeAsync(0);
  await jest.runAllTimersAsync();

  return pending;
}

function short({
  figi,
  ticker,
  name,
  type,
  classCode,
  tradable,
}: TInvestmentsInstrument): TInvestmentsInstrumentShort {
  return { figi, ticker, name, type, classCode, tradable };
}

function sberMode(
  figi: string,
  classCode: string,
): TInvestmentsInstrumentShort {
  return {
    figi,
    ticker: 'SBER',
    name: 'Сбербанк',
    type: 'INSTRUMENT_TYPE_SHARE',
    classCode,
    tradable: false,
  };
}

function fundMode(
  figi: string,
  classCode: string,
): TInvestmentsInstrumentShort {
  return {
    figi,
    ticker: 'FUND',
    name: 'Фонд',
    type: 'INSTRUMENT_TYPE_ETF',
    classCode,
    tradable: false,
  };
}

function bondMode(
  base: TInvestmentsInstrument,
  classCode: string,
): TInvestmentsInstrumentShort {
  return {
    figi: `${base.figi.slice(0, -4)}${classCode}`,
    ticker: base.ticker,
    name: base.name,
    type: base.type,
    classCode,
    tradable: false,
  };
}

function createAsset(
  slug: string,
  type: EAssetType = EAssetType.Stock,
): AssetRecord {
  return {
    id: 'asset-1',
    name: slug,
    slug,
    type,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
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
