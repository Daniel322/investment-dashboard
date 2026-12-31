import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { EHistoryStep } from '@application/history/application/history-step';
import {
  HistoryCandleRow,
  HistoryPointRow,
  IHistoryRepository,
} from './history.repository.interface';
import { HISTORY_CANDLES_QUERY, HISTORY_POINTS_QUERY } from './history.queries';

/** Единицы date_trunc: шаг point агрегирует сам вызывающий. */
const TRUNC_UNITS: Partial<Record<EHistoryStep, string>> = {
  [EHistoryStep.Hour]: 'hour',
  [EHistoryStep.Day]: 'day',
};

@Injectable()
export class HistoryRepository implements IHistoryRepository {
  constructor(
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async points(
    context: IContext,
    assetId: string,
    from: Date,
    to: Date,
  ): Promise<Result<HistoryPointRow[], Error>> {
    context.startSection('history.repository.points');
    try {
      return await this.database.query<HistoryPointRow>(
        context,
        HISTORY_POINTS_QUERY,
        [assetId, from, to],
      );
    } finally {
      context.endSection('history.repository.points');
    }
  }

  public async candles(
    context: IContext,
    assetId: string,
    from: Date,
    to: Date,
    step: EHistoryStep,
  ): Promise<Result<HistoryCandleRow[], Error>> {
    context.startSection('history.repository.candles');
    try {
      const unit = TRUNC_UNITS[step];
      if (unit === undefined) {
        return Result.fail(
          new AppError('The point step is aggregated by the caller'),
        );
      }

      return await this.database.query<HistoryCandleRow>(
        context,
        HISTORY_CANDLES_QUERY,
        [assetId, from, to, unit],
      );
    } finally {
      context.endSection('history.repository.candles');
    }
  }
}
