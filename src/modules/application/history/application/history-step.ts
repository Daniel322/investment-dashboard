/** Шаг истории: точки без агрегации, свечи по часу или по дню. */
export enum EHistoryStep {
  Point = 'point',
  Hour = 'hour',
  Day = 'day',
}

/**
 * Предел срока по шагу в днях: защищает от слишком большого ответа.
 * point за год — около 105 тысяч записей, поэтому точкам отведено 7 дней.
 */
export const HISTORY_STEP_LIMITS: Record<EHistoryStep, number> = {
  [EHistoryStep.Point]: 7,
  [EHistoryStep.Hour]: 365,
  [EHistoryStep.Day]: 3650,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Предел срока шага в миллисекундах. */
export function historyStepLimitMs(step: EHistoryStep): number {
  return HISTORY_STEP_LIMITS[step] * MS_PER_DAY;
}
