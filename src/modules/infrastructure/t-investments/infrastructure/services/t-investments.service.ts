import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import {
  ITInvestmentsService,
  TInvestAccount,
  TInvestInstrumentType,
  TInvestInstrumentPosition,
  TInvestMoneyPosition,
  TInvestmentsBond,
  TInvestmentsInstrument,
  TInvestmentsInstrumentShort,
  TInvestmentsPrice,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import {
  T_INVEST_NOT_FOUND,
  toTInvestmentsError,
  TInvestmentsError,
} from './t-investments.error';
import {
  T_INVEST_REST_API,
  type TInvestRestApi,
} from './t-investments.rest-client';

const NANO = 1_000_000_000;

const INSTRUMENT_TYPES: readonly TInvestInstrumentType[] = [
  'INSTRUMENT_TYPE_UNSPECIFIED',
  'INSTRUMENT_TYPE_BOND',
  'INSTRUMENT_TYPE_SHARE',
  'INSTRUMENT_TYPE_CURRENCY',
  'INSTRUMENT_TYPE_ETF',
  'INSTRUMENT_TYPE_FUTURES',
  'INSTRUMENT_TYPE_SP',
  'INSTRUMENT_TYPE_OPTION',
  'INSTRUMENT_TYPE_CLEARING_CERTIFICATE',
];

/**
 * Запросы к T-Invest API.
 *
 * Проверяет ответы: REST-клиент приходит без типов, поэтому форма ответа
 * проверяется здесь. Повторы — забота вызывающего: сервис делает один запрос и
 * помечает ошибку как повторяемую, если сбой обычно проходит сам.
 */
@Injectable()
export class TInvestmentsService implements OnModuleInit, ITInvestmentsService {
  private readonly logger = new Logger(TInvestmentsService.name);

  /**
   * Таймаут одного запроса в миллисекундах, TINVEST_TIMEOUT_MS. REST-клиент не
   * принимает таймаут, поэтому ожидание ограничивается снаружи: сам запрос при
   * этом не прерывается.
   */
  private readonly requestTimeoutMs: number;

  constructor(
    @Inject(T_INVEST_REST_API)
    private readonly rest: TInvestRestApi,
    configService: ConfigService,
  ) {
    this.requestTimeoutMs =
      configService.getOrThrow<number>('tinvest.timeoutMs');
  }

  /** Проверяет токен одним дешёвым запросом: с неверным токеном приложение не стартует. */
  public async onModuleInit(): Promise<void> {
    await this.call('check the access token', () =>
      this.rest.usersServiceGetInfo({}),
    );
    this.logger.log('Successfully connected to T-Invest API');
  }

  public async findInstruments(
    context: IContext,
    query: string,
  ): Promise<Result<TInvestmentsInstrumentShort[], Error>> {
    context.startSection('t-investments.service.find-instruments');
    try {
      const response = await this.call('find instruments', () =>
        this.rest.instrumentsServiceFindInstrument({ query }),
      );
      const instruments = readList(response, 'instruments', readShort);
      return instruments === undefined
        ? Result.fail(
            new AppError('Unexpected response of T-Invest API to the search'),
          )
        : Result.success(instruments);
    } catch (error) {
      return Result.fail(toTInvestmentsError('find instruments', error));
    } finally {
      context.endSection('t-investments.service.find-instruments');
    }
  }

  public async findInstrument(
    context: IContext,
    ticker: string,
    classCode: string,
  ): Promise<Result<TInvestmentsInstrument | undefined, Error>> {
    context.startSection('t-investments.service.find-instrument');
    try {
      const response = await this.call('find the instrument', () =>
        this.rest.instrumentsServiceGetInstrumentBy({
          idType: 'INSTRUMENT_ID_TYPE_TICKER',
          classCode,
          id: ticker,
        }),
      );
      const instrument = readInstrument(response);
      return instrument === undefined
        ? Result.fail(
            new AppError(
              `Unexpected response of T-Invest API to the request of ${ticker} in ${classCode}`,
            ),
          )
        : Result.success(instrument);
    } catch (error) {
      return isNotFound(error)
        ? Result.success(undefined)
        : Result.fail(toTInvestmentsError('find the instrument', error));
    } finally {
      context.endSection('t-investments.service.find-instrument');
    }
  }

  public async getInstrument(
    context: IContext,
    figi: string,
  ): Promise<Result<TInvestmentsInstrument, Error>> {
    context.startSection('t-investments.service.get-instrument');
    try {
      const response = await this.call('get the instrument', () =>
        this.rest.instrumentsServiceGetInstrumentBy({
          idType: 'INSTRUMENT_ID_TYPE_FIGI',
          classCode: '',
          id: figi,
        }),
      );
      const instrument = readInstrument(response);
      return instrument === undefined
        ? Result.fail(
            new AppError(
              `Unexpected response of T-Invest API to the request of ${figi}`,
            ),
          )
        : Result.success(instrument);
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the instrument', error));
    } finally {
      context.endSection('t-investments.service.get-instrument');
    }
  }

  public async getBond(
    context: IContext,
    figi: string,
  ): Promise<Result<TInvestmentsBond, Error>> {
    context.startSection('t-investments.service.get-bond');
    try {
      const response = await this.call('get the bond', () =>
        this.rest.instrumentsServiceBondBy({
          idType: 'INSTRUMENT_ID_TYPE_FIGI',
          classCode: '',
          id: figi,
        }),
      );
      const instrument = readInstrument(response);
      if (instrument === undefined) {
        return Result.fail(
          new AppError(
            `Unexpected response of T-Invest API to get the bond ${figi}`,
          ),
        );
      }

      const nominal = readNominal(rawInstrument(response));
      if (nominal === undefined) {
        return Result.fail(new AppError(`Bond ${figi} has no nominal`));
      }

      if (nominal.currency === '') {
        return Result.fail(
          new AppError(`Bond ${figi} has no nominal currency`),
        );
      }

      return Result.success({ instrument, nominal });
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the bond', error));
    } finally {
      context.endSection('t-investments.service.get-bond');
    }
  }

  /** Счета приложения: идентификатор, название и тип. */
  public async getAccounts(
    context: IContext,
  ): Promise<Result<TInvestAccount[], Error>> {
    context.startSection('t-investments.service.get-accounts');
    try {
      const response = await this.call('get the accounts', () =>
        this.rest.usersServiceGetAccounts({}),
      );
      const accounts = readList(response, 'accounts', readAccount);
      return accounts === undefined
        ? Result.fail(
            new AppError('Unexpected response of T-Invest API to the accounts'),
          )
        : Result.success(accounts);
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the accounts', error));
    } finally {
      context.endSection('t-investments.service.get-accounts');
    }
  }

  /** Позиции инструментов портфеля счёта. */
  public async getPortfolio(
    context: IContext,
    accountId: string,
  ): Promise<Result<TInvestInstrumentPosition[], Error>> {
    context.startSection('t-investments.service.get-portfolio');
    try {
      const response = await this.call('get the portfolio', () =>
        this.rest.operationsServiceGetPortfolio({ accountId }),
      );
      const positions = readList(response, 'positions', (value) =>
        readQuantityPosition(value, 'figi'),
      );
      return positions === undefined
        ? Result.fail(
            new AppError(
              'Unexpected response of T-Invest API to the portfolio',
            ),
          )
        : Result.success(positions);
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the portfolio', error));
    } finally {
      context.endSection('t-investments.service.get-portfolio');
    }
  }

  /** Денежные позиции счёта: доступные плюс заблокированные. */
  public async getMoneyPositions(
    context: IContext,
    accountId: string,
  ): Promise<Result<TInvestMoneyPosition[], Error>> {
    context.startSection('t-investments.service.get-money-positions');
    try {
      const response = await this.call('get the money positions', () =>
        this.rest.operationsServiceGetPositions({ accountId }),
      );
      const positions = readList(response, 'money', (value) =>
        readMoneyPosition(value),
      );
      return positions === undefined
        ? Result.fail(
            new AppError(
              'Unexpected response of T-Invest API to the money positions',
            ),
          )
        : Result.success(positions);
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the money positions', error));
    } finally {
      context.endSection('t-investments.service.get-money-positions');
    }
  }

  public async getLastPrices(
    context: IContext,
    figis: readonly string[],
  ): Promise<Result<TInvestmentsPrice[], Error>> {
    context.startSection('t-investments.service.get-last-prices');
    try {
      const response = await this.call('get the last prices', () =>
        this.rest.marketDataServiceGetLastPrices({
          instrumentId: [...figis],
        }),
      );
      return toPrices(response, 'lastPrices', 'get the last prices');
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the last prices', error));
    } finally {
      context.endSection('t-investments.service.get-last-prices');
    }
  }

  public async getClosePrices(
    context: IContext,
    figis: readonly string[],
  ): Promise<Result<TInvestmentsPrice[], Error>> {
    context.startSection('t-investments.service.get-close-prices');
    try {
      const response = await this.call('get the close prices', () =>
        this.rest.marketDataServiceGetClosePrices({
          instruments: figis.map((instrumentId) => ({ instrumentId })),
        }),
      );
      return toPrices(response, 'closePrices', 'get the close prices');
    } catch (error) {
      return Result.fail(toTInvestmentsError('get the close prices', error));
    } finally {
      context.endSection('t-investments.service.get-close-prices');
    }
  }

  /** Ждёт ответ не дольше requestTimeoutMs и приводит сбой к TInvestmentsError. */
  private async call<T>(
    subject: string,
    request: () => Promise<T>,
  ): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new TInvestmentsError(
              `Failed to ${subject}: no response within ${this.requestTimeoutMs} ms`,
              { retriable: true },
            ),
          ),
        this.requestTimeoutMs,
      );
    });

    try {
      return await Promise.race([request(), timeout]);
    } catch (error) {
      throw toTInvestmentsError(subject, error);
    } finally {
      clearTimeout(timer);
    }
  }
}

function toPrices(
  response: unknown,
  key: string,
  subject: string,
): Result<TInvestmentsPrice[], Error> {
  const prices = readList(response, key, readPrice);
  return prices === undefined
    ? Result.fail(
        new AppError(`Unexpected response of T-Invest API to ${subject}`),
      )
    : Result.success(prices);
}

/** «Инструмент не найден» — не сбой: вызывающий попробует другой режим торгов. */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof TInvestmentsError && error.code === T_INVEST_NOT_FOUND
  );
}

/** Читает список из ответа; нет ключа — пустой список, не список — undefined. */
function readList<T>(
  response: unknown,
  key: string,
  readItem: (value: unknown) => T | undefined,
): T[] | undefined {
  if (typeof response !== 'object' || response === null) {
    return undefined;
  }

  const raw = (response as Record<string, unknown>)[key];
  if (raw === undefined) {
    return [];
  }
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const items: unknown[] = raw;

  // Элемент без обязательных полей пропускается: остальные цены остаются доступны.
  return items.flatMap((item) => {
    const parsed = readItem(item);
    return parsed === undefined ? [] : [parsed];
  });
}

function readShort(value: unknown): TInvestmentsInstrumentShort | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const { figi, ticker, name, instrumentKind } = fields;
  if (typeof figi !== 'string' || figi === '' || typeof ticker !== 'string') {
    return undefined;
  }

  return {
    figi,
    ticker,
    name: typeof name === 'string' ? name : '',
    type:
      INSTRUMENT_TYPES.find((type) => type === instrumentKind) ??
      'INSTRUMENT_TYPE_UNSPECIFIED',
    classCode: typeof fields.classCode === 'string' ? fields.classCode : '',
    tradable: fields.apiTradeAvailableFlag === true,
  };
}

function readInstrument(response: unknown): TInvestmentsInstrument | undefined {
  const value = rawInstrument(response);
  if (value === undefined) {
    return undefined;
  }

  const short = readShort(value);
  if (short === undefined) {
    return undefined;
  }

  return {
    ...short,
    currency: typeof value.currency === 'string' ? value.currency : '',
    exchange: typeof value.exchange === 'string' ? value.exchange : '',
  };
}

/** Сырой инструмент из ответа: ключ instrument, форма не проверяется. */
function rawInstrument(response: unknown): Record<string, unknown> | undefined {
  if (typeof response !== 'object' || response === null) {
    return undefined;
  }

  return (response as { instrument?: unknown }).instrument as Record<
    string,
    unknown
  >;
}

/** Счёт приложения: id, name, type; без обязательных — пропускается. */
function readAccount(value: unknown): TInvestAccount | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const { id, name, type } = value as Record<string, unknown>;
  if (typeof id !== 'string' || id === '') {
    return undefined;
  }

  return {
    id,
    name: typeof name === 'string' ? name : '',
    type: typeof type === 'string' ? type : '',
  };
}

/** Позиция с количеством: ключ keyName и units/nano; неполная — undefined. */
function readQuantityPosition(
  value: unknown,
  keyName: 'figi',
): TInvestInstrumentPosition | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const key = fields[keyName];
  const quantity = readQuotation(fields.quantity);
  if (typeof key !== 'string' || key === '' || quantity === undefined) {
    return undefined;
  }

  return { figi: key, quantity };
}

/** Денежная позиция: валюта и сумма available + blocked. */
function readMoneyPosition(value: unknown): TInvestMoneyPosition | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const currency = fields.currency;
  const available = readQuotation(fields.availableValue);
  const blocked = readQuotation(fields.blockedValue);
  if (typeof currency !== 'string' || currency === '') {
    return undefined;
  }

  const quantity = new Decimal(available ?? 0).plus(blocked ?? 0);
  return { currency, quantity: quantity.toFixed() };
}

/** Номинал облигации: значение из units/nano; нет номинала — undefined. */
function readNominal(
  instrument: unknown,
): TInvestmentsBond['nominal'] | undefined {
  if (typeof instrument !== 'object' || instrument === null) {
    return undefined;
  }

  const { nominal } = instrument as Record<string, unknown>;
  if (typeof nominal !== 'object' || nominal === null) {
    return undefined;
  }

  const currency = (nominal as Record<string, unknown>).currency;
  const value = readQuotation(nominal);
  if (value === undefined) {
    return undefined;
  }

  return {
    currency: typeof currency === 'string' ? currency : '',
    value,
  };
}

function readPrice(value: unknown): TInvestmentsPrice | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const { figi, price, time } = value as Record<string, unknown>;
  const decimal = readQuotation(price);
  if (typeof figi !== 'string' || figi === '' || decimal === undefined) {
    return undefined;
  }

  return {
    figi,
    price: decimal,
    time: typeof time === 'string' ? new Date(time) : new Date(0),
  };
}

/** Котировка — целая и нанодробная части; возвращается десятичной строкой. */
function readQuotation(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const { units, nano } = value as Record<string, unknown>;
  if (
    (units !== undefined && typeof units !== 'string') ||
    (nano !== undefined && typeof nano !== 'number')
  ) {
    return undefined;
  }

  try {
    const decimal = new Decimal(units ?? '0').plus(
      new Decimal(nano ?? 0).div(NANO),
    );
    return decimal.isFinite() ? decimal.toFixed() : undefined;
  } catch {
    return undefined;
  }
}
