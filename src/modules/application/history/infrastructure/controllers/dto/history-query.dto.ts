import {
  IsEnum,
  IsOptional,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { isISO8601 } from 'class-validator';
import { EHistoryStep } from '@application/history/application/history-step';

/** Явное смещение в конце строки: Z или ±hh:mm. */
const WITH_OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/u;

/**
 * Допускает только ISO 8601 с явным смещением.
 *
 * Строка без зоны означала бы разное время в зависимости от зоны процесса,
 * поэтому она отклоняется, а не толкуется по-местному.
 */
@ValidatorConstraint({ name: 'historyDate', async: false })
export class HistoryDateConstraint implements ValidatorConstraintInterface {
  public validate(value: unknown): boolean {
    if (typeof value !== 'string' || !WITH_OFFSET.test(value)) {
      return false;
    }

    return isISO8601(value);
  }

  public defaultMessage(args: ValidationArguments): string {
    return `${args.property} must be an ISO 8601 date with an offset`;
  }
}

/** Параметры GET api/v1/assets/:id/history; всё необязательно. */
export class HistoryQueryDto {
  /** Шаг истории; по умолчанию day. */
  @IsOptional()
  @IsEnum(EHistoryStep)
  public readonly step?: EHistoryStep;

  /** Начало полузакрытого интервала в ISO 8601 со смещением; по умолчанию 30 дней назад. */
  @IsOptional()
  @Validate(HistoryDateConstraint)
  public readonly from?: string;

  /** Конец интервала (не включается) в ISO 8601 со смещением; по умолчанию сейчас. */
  @IsOptional()
  @Validate(HistoryDateConstraint)
  public readonly to?: string;
}
