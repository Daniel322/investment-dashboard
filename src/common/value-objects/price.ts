import Decimal from 'decimal.js';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Quantity } from './quantity';

const MINOR_SCALE = 8;
const MINOR_MULTIPLIER = 10 ** MINOR_SCALE;

/**
 * Сумма денег в одной валюте (USD) с точной десятичной арифметикой.
 *
 * Создаётся из внешней десятичной строки (REST, Bybit) или из целых минорных
 * единиц (база данных). Никогда из float: весь смысл value object — сохранить
 * сумму точно.
 */
export class Price {
  private constructor(private readonly value: Decimal) {}

  /** Разбирает внешнюю десятичную строку, например "97543.21". */
  public static fromDecimal(input: string): Result<Price, Error> {
    if (typeof input !== 'string' || input.trim() === '') {
      return Result.fail(new AppError(`Invalid price: ${input}`));
    }

    let value: Decimal;
    try {
      value = new Decimal(input.trim());
    } catch {
      return Result.fail(new AppError(`Invalid price: ${input}`));
    }

    if (!value.isFinite()) {
      return Result.fail(new AppError(`Invalid price: ${input}`));
    }

    return Result.success(new Price(value));
  }

  /** Создаёт цену из целых единиц 1e-8 USD, как она хранится в базе данных. */
  public static fromMinor(minor: number): Price {
    if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) {
      throw new TypeError(
        `Price minor units must be a safe integer, got ${minor}`,
      );
    }

    return new Price(new Decimal(minor).div(MINOR_MULTIPLIER));
  }

  /**
   * Целые единицы 1e-8 USD с округлением половины вверх до минорной точности.
   * Бросает TypeError, если результат не влезает в безопасное целое JS: такие
   * цены не должны попадать в базу.
   */
  public get minor(): number {
    const minor = this.value
      .times(MINOR_MULTIPLIER)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

    if (
      !minor.isInteger() ||
      minor.abs().greaterThan(Number.MAX_SAFE_INTEGER)
    ) {
      throw new TypeError(
        `Price ${this.value.toString()} does not fit a safe integer in 1e-8 USD units`,
      );
    }

    return minor.toNumber();
  }

  public isNegative(): boolean {
    return this.value.isNegative();
  }

  /**
   * Стоимость количества актива: цена × количество, округлённая до 1e-8 USD
   * половиной вверх — в тех же единицах, в каких цена хранится.
   */
  public times(quantity: Quantity): Price {
    return new Price(
      this.value
        .times(quantity.toString())
        .toDecimalPlaces(MINOR_SCALE, Decimal.ROUND_HALF_UP),
    );
  }

  public plus(other: Price): Price {
    return new Price(this.value.plus(other.value));
  }

  /** Читаемая десятичная строка без экспоненциальной записи, например "97543.21". */
  public toString(): string {
    return this.value.toFixed();
  }

  public toJSON(): string {
    return this.toString();
  }
}
