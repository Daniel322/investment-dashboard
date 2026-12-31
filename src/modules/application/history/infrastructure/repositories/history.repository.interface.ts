import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { EHistoryStep } from '@application/history/application/history-step';

export const IHistoryRepository = Symbol('IHistoryRepository');

/**
 * Точка истории: событие цены актива; price — целые 1e-8 USD числом.
 * Соединение глобально парсит int8 как number, поэтому строк из базы нет.
 */
export type HistoryPointRow = {
  time: Date;
  price: number;
};

/** Свеча интервала: четыре цены в целых 1e-8 USD и число точек. */
export type HistoryCandleRow = {
  bucket: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  count: number;
};

export type IHistoryRepository = {
  /** Точки события asset.price-updated актива за полузакрытый интервал. */
  points(
    context: IContext,
    assetId: string,
    from: Date,
    to: Date,
  ): Promise<Result<HistoryPointRow[], Error>>;
  /** Свечи за интервал; шаг агрегации — только hour или day. */
  candles(
    context: IContext,
    assetId: string,
    from: Date,
    to: Date,
    step: EHistoryStep,
  ): Promise<Result<HistoryCandleRow[], Error>>;
};
