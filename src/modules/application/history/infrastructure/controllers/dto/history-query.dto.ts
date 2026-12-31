import { IsISO8601, IsEnum, IsOptional } from 'class-validator';
import { EHistoryStep } from '@application/history/application/history-step';

/** Параметры GET api/v1/assets/:id/history; всё необязательно. */
export class HistoryQueryDto {
  /** Шаг истории; по умолчанию day. */
  @IsOptional()
  @IsEnum(EHistoryStep)
  public readonly step?: EHistoryStep;

  /** Начало полузакрытого интервала в ISO 8601; по умолчанию 30 дней назад. */
  @IsOptional()
  @IsISO8601()
  public readonly from?: string;

  /** Конец интервала (не включается) в ISO 8601; по умолчанию сейчас. */
  @IsOptional()
  @IsISO8601()
  public readonly to?: string;
}
