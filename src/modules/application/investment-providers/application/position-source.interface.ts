import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';

export const IPositionSource = Symbol('IPositionSource');

/** Запись счёта: что и сколько лежит у приложения. */
export type AccountPositionRecord = {
  /** Имя ассета, например "Bitcoin" или "BTC". */
  name: string;
  /** Слаг ассета: тикер приложения в нижнем регистре или код валюты. */
  slug: string;
  /** Тип ассета, например crypto или bond. */
  type: string;
  /** Количество десятичной строкой. */
  quantity: string;
};

/** Источник позиций: интеграция, возвращающая записи счёта. */
export type PositionSource = {
  /** Имя источника, например bybit или tintvest. */
  readonly name: string;
  /** Записи счёта приложения; accountId — счёт, если он у источника есть. */
  positions(
    context: IContext,
    accountId: string | null,
  ): Promise<Result<AccountPositionRecord[], Error>>;
};

export const IPositionSources = Symbol('IPositionSources');

/** Реестр источников позиций по имени. */
export type IPositionSources = {
  /** Имена зарегистрированных источников. */
  readonly names: readonly string[];
  /** Источник по имени или undefined, если такого нет. */
  forSource(name: string): PositionSource | undefined;
};
