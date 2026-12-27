import { Inject, Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Retry } from '@common/utils/retry';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import {
  ITInvestmentsService,
  TInvestInstrumentType,
  TInvestmentsInstrument,
  TInvestmentsInstrumentShort,
  TInvestmentsPrice,
} from '@infrastructure/t-investments/application/t-investments.service.interface';

/** Повторяет только то, что сама ошибка пометила как повторяемой. */
const RETRY = new Retry({ attempts: 3, delayMs: 1_000 });

/** Где ищется инструмент: типы инструментов и режимы торгов основной площадки. */
type Market = {
  types: readonly TInvestInstrumentType[];
  /** Режимы торгов в порядке приоритета. */
  classes: readonly string[];
};

const MARKETS: Partial<Record<EAssetType, Market>> = {
  [EAssetType.Stock]: {
    types: ['INSTRUMENT_TYPE_SHARE', 'INSTRUMENT_TYPE_ETF'],
    classes: ['TQBR', 'TQTF', 'SPBXM'],
  },
  // Золото торгуется на валютном рынке Мосбиржи как пара к рублю.
  [EAssetType.Gold]: {
    types: ['INSTRUMENT_TYPE_CURRENCY'],
    classes: ['CETS'],
  },
  // Корпоративные облигации живут в TQCB, ОФЗ — в TQOB; на TQBR их нет.
  [EAssetType.Bond]: {
    types: ['INSTRUMENT_TYPE_BOND'],
    classes: ['TQCB', 'TQOB'],
  },
};

const DOLLAR_MARKET: Market = {
  types: ['INSTRUMENT_TYPE_CURRENCY'],
  classes: ['CETS'],
};

const EURO_MARKET: Market = {
  types: ['INSTRUMENT_TYPE_CURRENCY'],
  classes: ['CETS'],
};

/**
 * Золото на валютном рынке Мосбиржи: пара к рублю. Слаг ассета типа Gold не
 * используется — инструмент всегда этот.
 */
export const T_INVESTMENTS_GOLD_TICKER = 'GLDRUB_TOM';

/** Тикер курса доллара: на него делятся рублёвые цены. */
const USD_TICKER = 'USD000UTSTOM';

/**
 * Нечёткий поиск — запасной путь для бумаг вне основных площадок. По тикеру
 * короче трёх символов он отвечает 8–30 секунд и возвращает тысячи
 * инструментов, поэтому такие тикеры считаются ненайденными сразу.
 */
const MIN_FUZZY_TICKER_LENGTH = 3;

/** Режимы торгов основных площадок; у основного режима приоритет. */
const CLASS_PRIORITY: readonly string[] = [
  'TQBR',
  'TQTF',
  'SPBXM',
  'TQCB',
  'TQOB',
  'CETS',
];

/** С классического FIGI начинается идентификатор основного инструмента бумаги. */
const PRIMARY_FIGI_PREFIX = 'BBG';

const USD = 'USD';
const RUB = 'RUB';

/** Тикер курса евро к рублю; запасной — второй режим торгов. */
const EUR_TICKER = 'EUR000UTSTOM';
const EUR_FALLBACK_TICKER = 'EUR_RUB__TOM';

/** Наличные, которые обслуживает адаптер: слаг ассета — код валюты. */
const CASH_CURRENCIES = new Set(['usd', 'eur', 'rub']);

/**
 * Цена ассета с рынка Т-Инвестиций.
 *
 * Инструмент ищется по тикеру: слаг ассета в любом регистре, а для золота —
 * пара к рублю. Сначала тикер ищется на основной площадке, где он задаёт
 * единственный инструмент; если его там нет — остаётся нечёткий поиск. Найденный
 * инструмент запоминается до перезапуска. Цена приводится к USD: инструменты в
 * долларах берутся как есть, рублёвые делятся на курс доллара из того же API.
 * Если последней цены нет — берётся цена закрытия последней сессии.
 *
 * Курс доллара запрашивается один раз на контекст: джоб цен обходит все ассеты
 * тика с одним контекстом, и рублёвые цены тика считаются по одному курсу.
 */
@Injectable()
export class TInvestmentsAssetPriceAdapter implements IAssetPriceAdapter {
  public readonly assetTypes = [
    EAssetType.Stock,
    EAssetType.Gold,
    EAssetType.Bond,
    EAssetType.Cash,
  ];

  private readonly logger = new Logger(TInvestmentsAssetPriceAdapter.name);

  private readonly instruments = new Map<string, TInvestmentsInstrument>();

  /**
   * Курс доллара на проход: контекст — начатый запрос курса.
   *
   * Запомнен промис, а не готовое значение: одновременные вызовы с тем же
   * контекстом получают тот же запрос, а не стартуют свой. Неудача запоминается
   * наравне с удачей: остальные рублёвые ассеты прохода падают сразу с той же
   * ошибкой и не переспрашивают упавший API. Вместе с контекстом запись уходит
   * в сборку мусора, следующий проход начинает с чистого листа.
   */
  private readonly usdRates = new WeakMap<
    IContext,
    Promise<Result<Decimal, Error>>
  >();

  /**
   * Курс евро к доллару на проход: кэш устроен как у курса доллара.
   */
  private readonly euroRates = new WeakMap<
    IContext,
    Promise<Result<Decimal, Error>>
  >();

  constructor(
    @Inject(ITInvestmentsService)
    private readonly service: ITInvestmentsService,
  ) {}

  public async getPrice(
    context: IContext,
    asset: AssetRecord,
  ): Promise<Result<Price, Error>> {
    context.startSection('t-investments-asset-price.adapter.get-price');
    try {
      if (asset.type === EAssetType.Cash) {
        return await this.cashPrice(context, asset.slug);
      }

      const market = MARKETS[asset.type];
      if (market === undefined) {
        return Result.fail(
          new AppError(
            `Price of asset type "${asset.type}" is not served by T-Investments`,
          ),
        );
      }

      const ticker = this.tickerOf(asset);
      if (ticker.isExceptional()) {
        return Result.fail(ticker.exception);
      }

      const instrument = await this.resolve(context, ticker.value, market);
      if (instrument.isExceptional()) {
        return Result.fail(instrument.exception);
      }

      if (asset.type === EAssetType.Bond) {
        return await this.bondPrice(context, ticker.value, instrument.value);
      }

      // Валюту проверяем до запроса цены: если конвертировать её нечем, цена не нужна.
      const { currency, ticker: name } = instrument.value;
      const code = currency.toUpperCase();
      if (code !== USD && code !== RUB) {
        return Result.fail(
          new AppError(`Currency ${currency} of ${name} is not supported`),
        );
      }

      const quote = await this.quote(context, instrument.value);
      if (quote.isExceptional()) {
        return Result.fail(quote.exception);
      }

      return await this.toUsd(
        context,
        code === USD,
        new Decimal(quote.value.price),
      );
    } finally {
      context.endSection('t-investments-asset-price.adapter.get-price');
    }
  }

  /**
   * Цена облигации: котировка идёт в процентах от номинала, и номинал каждый
   * раз запрашивается заново — у бумаг с амортизацией он меняется. Валюты в
   * результатах поиска у облигаций нет, поэтому и валюта, и номинал берутся
   * из полного описания BondBy. Цена — чистая, без НКД, в валюте облигации;
   * дальше она идёт в USD тем же путём, что рублёвые акции.
   */
  private async bondPrice(
    context: IContext,
    ticker: string,
    instrument: TInvestmentsInstrument,
  ): Promise<Result<Price, Error>> {
    const bond = await RETRY.run(() =>
      this.service.getBond(context, instrument.figi),
    );
    if (bond.isExceptional()) {
      return Result.fail(bond.exception);
    }

    const currency = bond.value.instrument.currency.toUpperCase();
    if (currency !== USD && currency !== RUB) {
      return Result.fail(
        new AppError(
          `Currency ${bond.value.instrument.currency} of ${ticker} is not supported`,
        ),
      );
    }

    const nominal = new Decimal(bond.value.nominal.value);
    if (!nominal.greaterThan(0)) {
      return Result.fail(
        new AppError(
          `The nominal ${bond.value.nominal.value} ${bond.value.nominal.currency} of ${ticker} is not positive`,
        ),
      );
    }

    if (bond.value.nominal.currency.toUpperCase() !== currency) {
      return Result.fail(
        new AppError(
          `The nominal currency ${bond.value.nominal.currency} of ${ticker} differs from the bond currency ${currency}`,
        ),
      );
    }

    const quote = await RETRY.run(() => this.quote(context, instrument));
    if (quote.isExceptional()) {
      return Result.fail(quote.exception);
    }

    const amount = new Decimal(quote.value.price).times(nominal).div(100);
    return await this.toUsd(context, currency === USD, amount);
  }

  /** Тикер, по которому ищется инструмент: слаг ассета, а для золота — пара к рублю. */
  private tickerOf(asset: AssetRecord): Result<string, Error> {
    if (asset.type === EAssetType.Gold) {
      return Result.success(T_INVESTMENTS_GOLD_TICKER);
    }

    const slug = Slug.create(asset.slug);
    return slug.isExceptional()
      ? Result.fail(slug.exception)
      : Result.success(slug.value.toString().toUpperCase());
  }

  /** Находит основной инструмент тикера на рынке. */
  private async resolve(
    context: IContext,
    ticker: string,
    market: Market,
  ): Promise<Result<TInvestmentsInstrument, Error>> {
    const key = `${market.types.join('|')}:${ticker}`;
    const cached = this.instruments.get(key);
    if (cached !== undefined) {
      return Result.success(cached);
    }

    // Тикер на основной площадке задаёт единственный инструмент — без выбора из похожих.
    for (const classCode of market.classes) {
      const found = await RETRY.run(() =>
        this.service.findInstrument(context, ticker, classCode),
      );
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      const instrument = found.value;
      if (instrument !== undefined && market.types.includes(instrument.type)) {
        this.instruments.set(key, instrument);
        return Result.success(instrument);
      }
    }

    if (ticker.length < MIN_FUZZY_TICKER_LENGTH) {
      return Result.fail(
        new AppError(
          `Instrument ${ticker} is not found on ${market.classes.join(', ')}`,
        ),
      );
    }

    return await this.resolveBySearch(context, ticker, market, key);
  }

  /** Запасной путь для бумаг вне основных площадок: нечёткий поиск и выбор основного инструмента. */
  private async resolveBySearch(
    context: IContext,
    ticker: string,
    market: Market,
    key: string,
  ): Promise<Result<TInvestmentsInstrument, Error>> {
    const found = await RETRY.run(() =>
      this.service.findInstruments(context, ticker),
    );
    if (found.isExceptional()) {
      return Result.fail(found.exception);
    }

    const candidates = found.value.filter(
      (item) =>
        item.ticker.toUpperCase() === ticker &&
        market.types.includes(item.type),
    );
    const match = selectInstrument(candidates);
    if (match === undefined) {
      return Result.fail(new AppError(`Instrument ${ticker} is not found`));
    }
    if (candidates.length > 1) {
      const others = candidates
        .filter((item) => item !== match)
        .map(describe)
        .join(', ');
      this.logger.warn(
        `${candidates.length} instruments match ${ticker}; taking ${match.classCode} (${match.figi}), others: ${others}`,
      );
    }

    const instrument = await RETRY.run(() =>
      this.service.getInstrument(context, match.figi),
    );
    if (instrument.isExceptional()) {
      return Result.fail(instrument.exception);
    }

    this.instruments.set(key, instrument.value);
    return instrument;
  }

  /**
   * Курс наличных к доллару: слаг ассета задаёт валюту. Доллар — всегда 1,
   * без запросов; рубль — единица, делённая на курс доллара; евро — курс евро,
   * делённый на курс доллара. Курсы запрашиваются один раз на проход.
   */
  private async cashPrice(
    context: IContext,
    slug: string,
  ): Promise<Result<Price, Error>> {
    const currency = slug.toLowerCase();
    if (!CASH_CURRENCIES.has(currency)) {
      return Result.fail(
        new AppError(`Cash currency ${slug} is not served by T-Investments`),
      );
    }

    if (currency === 'usd') {
      return toPrice(new Decimal(1));
    }

    if (currency === 'rub') {
      const rate = await this.usdRate(context);
      return rate.isExceptional()
        ? Result.fail(rate.exception)
        : toPrice(new Decimal(1).div(rate.value));
    }

    const rate = await this.euroRate(context);
    return rate.isExceptional()
      ? Result.fail(rate.exception)
      : toPrice(rate.value);
  }

  /** Курс евро к доллару на проход: первый вызов запрашивает, остальные ждут. */
  private euroRate(context: IContext): Promise<Result<Decimal, Error>> {
    let rate = this.euroRates.get(context);
    if (rate === undefined) {
      rate = this.fetchEuroRate(context);
      this.euroRates.set(context, rate);
    }

    return rate;
  }

  /** Курс евро: котировка евро к рублю, делённая на курс доллара. */
  private async fetchEuroRate(
    context: IContext,
  ): Promise<Result<Decimal, Error>> {
    for (const ticker of [EUR_TICKER, EUR_FALLBACK_TICKER]) {
      const resolved = await this.resolve(context, ticker, EURO_MARKET);
      if (resolved.isExceptional()) {
        continue;
      }

      const quote = await this.quote(context, resolved.value);
      if (quote.isExceptional()) {
        continue;
      }

      const euro = new Decimal(quote.value.price);
      const dollar = await this.usdRate(context);
      if (dollar.isExceptional()) {
        return Result.fail(dollar.exception);
      }

      return dollar.value.isZero()
        ? Result.fail(new AppError('USD rate is zero'))
        : Result.success(euro.div(dollar.value));
    }

    return Result.fail(new AppError('EUR rate is not available'));
  }

  /** Последняя цена инструмента, а если сделок давно не было — цена закрытия. */
  private async quote(
    context: IContext,
    instrument: TInvestmentsInstrument,
  ): Promise<Result<TInvestmentsPrice, Error>> {
    const last = await RETRY.run(() =>
      this.service.getLastPrices(context, [instrument.figi]),
    );
    if (last.isExceptional()) {
      return Result.fail(last.exception);
    }
    const latest = last.value.find((item) => item.figi === instrument.figi);
    if (latest !== undefined) {
      return Result.success(latest);
    }

    const close = await RETRY.run(() =>
      this.service.getClosePrices(context, [instrument.figi]),
    );
    if (close.isExceptional()) {
      return Result.fail(close.exception);
    }
    const closed = close.value.find((item) => item.figi === instrument.figi);
    return closed === undefined
      ? Result.fail(new AppError(`No price for ${instrument.ticker}`))
      : Result.success(closed);
  }

  private async toUsd(
    context: IContext,
    inDollars: boolean,
    amount: Decimal,
  ): Promise<Result<Price, Error>> {
    if (inDollars) {
      return toPrice(amount);
    }

    // Точностью ведает Price: деление отдаётся как есть, без округления.
    const rate = await this.usdRate(context);
    return rate.isExceptional()
      ? Result.fail(rate.exception)
      : toPrice(amount.div(rate.value));
  }

  /** Курс доллара на проход: первый вызок запрашивает, остальные ждут тот же запрос. */
  private usdRate(context: IContext): Promise<Result<Decimal, Error>> {
    let rate = this.usdRates.get(context);
    if (rate === undefined) {
      rate = this.fetchUsdRate(context);
      this.usdRates.set(context, rate);
    }

    return rate;
  }

  /** Запрашивает курс доллара: находит инструмент и берёт его котировку. */
  private async fetchUsdRate(
    context: IContext,
  ): Promise<Result<Decimal, Error>> {
    const dollar = await this.resolve(context, USD_TICKER, DOLLAR_MARKET);
    if (dollar.isExceptional()) {
      return Result.fail(dollar.exception);
    }

    const quote = await this.quote(context, dollar.value);
    if (quote.isExceptional()) {
      return Result.fail(quote.exception);
    }

    const rate = new Decimal(quote.value.price);
    return rate.isZero()
      ? Result.fail(new AppError('USD rate is zero'))
      : Result.success(rate);
  }
}

/**
 * Выбирает основной инструмент бумаги.
 *
 * Нечёткий поиск находит несколько инструментов одной бумаги — по одному на
 * режим торгов, — и все они дают одну и ту же цену с точностью до валюты.
 * Основным считается доступный для торгов через API, на основной площадке, с
 * классическим FIGI.
 */
function selectInstrument(
  candidates: readonly TInvestmentsInstrumentShort[],
): TInvestmentsInstrumentShort | undefined {
  let best: TInvestmentsInstrumentShort | undefined;
  let bestRank = '';

  for (const candidate of candidates) {
    const rank = rankOf(candidate);
    if (best === undefined || rank < bestRank) {
      best = candidate;
      bestRank = rank;
    }
  }

  return best;
}

/** Меньше ранг — основной инструмент. */
function rankOf(instrument: TInvestmentsInstrumentShort): string {
  const classIndex = CLASS_PRIORITY.indexOf(instrument.classCode);
  return [
    instrument.tradable ? 0 : 1,
    classIndex === -1 ? CLASS_PRIORITY.length : classIndex,
    instrument.figi.startsWith(PRIMARY_FIGI_PREFIX) ? 0 : 1,
    instrument.classCode,
    instrument.figi,
  ].join(':');
}

function toPrice(value: Decimal): Result<Price, Error> {
  return Price.fromDecimal(value.toFixed());
}

function describe(instrument: TInvestmentsInstrumentShort): string {
  return `${instrument.ticker} (${instrument.figi}, ${instrument.classCode}, ${instrument.name})`;
}
