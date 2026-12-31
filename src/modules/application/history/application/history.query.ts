import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { EHistoryStep, historyStepLimitMs } from './history-step';

const DEFAULT_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Сырые параметры истории из запроса; всё необязательно. */
export type HistoryQueryParams = {
  step?: EHistoryStep;
  from?: string;
  to?: string;
};

/**
 * Разобранный запрос истории: шаг и полузакрытый интервал [from, to).
 * Умолчания — последние 30 дней при шаге day.
 */
export class HistoryQuery {
  private constructor(
    public readonly step: EHistoryStep,
    public readonly from: Date,
    public readonly to: Date,
  ) {}

  /** Разбирает сырые параметры: умолчания, порядок дат и предел срока шага. */
  public static create(
    params: HistoryQueryParams,
    now: Date,
  ): Result<HistoryQuery, Error> {
    const step = params.step ?? EHistoryStep.Day;

    let from: Date;
    if (params.from === undefined) {
      from = new Date(now.getTime() - DEFAULT_DAYS * MS_PER_DAY);
    } else {
      from = new Date(params.from);
      if (Number.isNaN(from.getTime())) {
        return Result.fail(new AppError(`Invalid from date: ${params.from}`));
      }
    }

    let to: Date;
    if (params.to === undefined) {
      to = now;
    } else {
      to = new Date(params.to);
      if (Number.isNaN(to.getTime())) {
        return Result.fail(new AppError(`Invalid to date: ${params.to}`));
      }
    }

    if (from.getTime() >= to.getTime()) {
      return Result.fail(new AppError('From must be earlier than to'));
    }

    if (to.getTime() - from.getTime() > historyStepLimitMs(step)) {
      return Result.fail(new AppError('Interval is wider than the step limit'));
    }

    return Result.success(new HistoryQuery(step, from, to));
  }
}
