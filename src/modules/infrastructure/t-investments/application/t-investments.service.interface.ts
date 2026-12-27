import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';

export const ITInvestmentsService = Symbol('ITInvestmentsService');

/** Тип инструмента в контракте T-Invest API. */
export type TInvestInstrumentType =
  | 'INSTRUMENT_TYPE_UNSPECIFIED'
  | 'INSTRUMENT_TYPE_BOND'
  | 'INSTRUMENT_TYPE_SHARE'
  | 'INSTRUMENT_TYPE_CURRENCY'
  | 'INSTRUMENT_TYPE_ETF'
  | 'INSTRUMENT_TYPE_FUTURES'
  | 'INSTRUMENT_TYPE_SP'
  | 'INSTRUMENT_TYPE_OPTION'
  | 'INSTRUMENT_TYPE_CLEARING_CERTIFICATE';

/** Инструмент из результатов поиска: без валюты и биржи. */
export type TInvestmentsInstrumentShort = {
  figi: string;
  ticker: string;
  name: string;
  type: TInvestInstrumentType;
  /** Режим торгов, например TQBR — основной режим Мосбиржи, SPBXM — СПБ. */
  classCode: string;
  /** Доступен ли инструмент для торгов через API. */
  tradable: boolean;
};

/** Инструмент целиком: результаты поиска плюс валюта и биржа торгов. */
export type TInvestmentsInstrument = TInvestmentsInstrumentShort & {
  /** Код валюты торгов, например RUB или USD. */
  currency: string;
  exchange: string;
};

/** Номинал облигации: валюта и значение десятичной строкой. */
export type TInvestmentsNominal = {
  currency: string;
  value: string;
};

/** Облигация целиком: полное описание инструмента и её номинал. */
export type TInvestmentsBond = {
  instrument: TInvestmentsInstrument;
  nominal: TInvestmentsNominal;
};

/** Цена инструмента в валюте его торгов. */
export type TInvestmentsPrice = {
  figi: string;
  /** Десятичная строка, например "285.5". */
  price: string;
  time: Date;
};

export type ITInvestmentsService = {
  /** Ищет инструменты по строке: тикеру, названию, ISIN или FIGI. */
  findInstruments(
    context: IContext,
    query: string,
  ): Promise<Result<TInvestmentsInstrumentShort[], Error>>;
  /**
   * Ищет инструмент по тикеру в заданном режиме торгов. undefined, если там
   * такого инструмента нет.
   */
  findInstrument(
    context: IContext,
    ticker: string,
    classCode: string,
  ): Promise<Result<TInvestmentsInstrument | undefined, Error>>;
  /** Возвращает инструмент по FIGI. */
  getInstrument(
    context: IContext,
    figi: string,
  ): Promise<Result<TInvestmentsInstrument, Error>>;
  /** Возвращает облигацию по FIGI: полное описание инструмента и номинал. */
  getBond(
    context: IContext,
    figi: string,
  ): Promise<Result<TInvestmentsBond, Error>>;
  /** Последние цены инструментов по FIGI. */
  getLastPrices(
    context: IContext,
    figis: readonly string[],
  ): Promise<Result<TInvestmentsPrice[], Error>>;
  /** Цены закрытия последней торговой сессии по FIGI. */
  getClosePrices(
    context: IContext,
    figis: readonly string[],
  ): Promise<Result<TInvestmentsPrice[], Error>>;
};
