import Decimal from 'decimal.js';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';

/** Точность колонки numeric(36, 18): 18 знаков до запятой и 18 после. */
const MAX_INTEGER_DIGITS = 18;
const MAX_FRACTION_DIGITS = 18;

/**
 * Количество актива с точной десятичной арифметикой.
 *
 * Создаётся из внешней десятичной строки (REST) или из строкового значения
 * numeric из базы. Никогда из float: точность криптовалютных сумм важнее
 * удобства. Допускает неположительные значения — они нужны для дельт событий;
 * проверка положительности — отдельный метод isPositive.
 */
export class Quantity {
  private constructor(private readonly value: Decimal) {}

  /** Разбирает внешнюю десятичную строку, например "0.5". */
  public static fromDecimal(input: string): Result<Quantity, Error> {
    if (typeof input !== 'string' || input.trim() === '') {
      return Result.fail(new AppError(`Invalid quantity: ${input}`));
    }

    let value: Decimal;
    try {
      value = new Decimal(input.trim());
    } catch {
      return Result.fail(new AppError(`Invalid quantity: ${input}`));
    }

    if (
      !value.isFinite() ||
      this.integerDigits(value) > MAX_INTEGER_DIGITS ||
      value.dp() > MAX_FRACTION_DIGITS
    ) {
      return Result.fail(new AppError(`Invalid quantity: ${input}`));
    }

    return Result.success(new Quantity(value));
  }

  private static integerDigits(value: Decimal): number {
    const integer = value.trunc().toFixed();
    return integer.replace('-', '').replace('.', '').length;
  }

  /** Больше нуля: хранение нуля и отрицательных количеств запрещено схемой. */
  public isPositive(): boolean {
    return this.value.isPositive() && !this.value.isZero();
  }

  /** after − before для дельты события; может быть отрицательной. */
  public minus(other: Quantity): Quantity {
    return new Quantity(this.value.minus(other.value));
  }

  /** Десятичная строка без экспоненты и хвостовых нулей, например "0.5". */
  public toString(): string {
    return this.value
      .toFixed()
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '');
  }

  public toJSON(): string {
    return this.toString();
  }
}
