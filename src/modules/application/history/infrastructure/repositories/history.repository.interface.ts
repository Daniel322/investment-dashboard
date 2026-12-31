import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { EHistoryStep } from '@application/history/application/history-step';

export const IHistoryRepository = Symbol('IHistoryRepository');

/** Точка истории: событие цены актива; price — целые 1e-8 USD строкой. */
export type HistoryPointRow = {
  time: Date;
  price: string;
};

/** Свеча интервала: четыре цены и число точек; всё строками из базы. */
export type HistoryCandleRow = {
  bucket: Date;
  open: string;
  high: string;
  low: string;
  close: string;
  count: string;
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
