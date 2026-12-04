import Decimal from 'decimal.js';
import { Result } from '../utils/result';

const MINOR_SCALE = 2;
const MINOR_MULTIPLIER = 10 ** MINOR_SCALE;

/**
 * Amount of money in a single currency (USD) with exact decimal arithmetic.
 *
 * Created from an external decimal string (REST, Bybit) or from integer
 * minor units (database). Never from a JavaScript float: the whole point of
 * the value object is to keep the amount exact.
 */
export class Price {
  private constructor(private readonly value: Decimal) {}

  /** Parses an external decimal string, e.g. "97543.21". */
  public static fromDecimal(input: string): Result<Price, Error> {
    if (typeof input !== 'string' || input.trim() === '') {
      return Result.fail(new Error(`Invalid price: ${input}`));
    }

    let value: Decimal;
    try {
      value = new Decimal(input.trim());
    } catch {
      return Result.fail(new Error(`Invalid price: ${input}`));
    }

    if (!value.isFinite()) {
      return Result.fail(new Error(`Invalid price: ${input}`));
    }

    return Result.success(new Price(value));
  }

  /** Builds a price from integer minor units (cents) as stored in the database. */
  public static fromMinor(minor: number): Price {
    if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) {
      throw new TypeError(
        `Price minor units must be a safe integer, got ${minor}`,
      );
    }

    return new Price(new Decimal(minor).div(MINOR_MULTIPLIER));
  }

  /** Integer minor units (cents), rounded half-up to the minor scale. */
  public get minor(): number {
    return this.value
      .times(MINOR_MULTIPLIER)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
  }

  public isNegative(): boolean {
    return this.value.isNegative();
  }

  public plus(other: Price): Price {
    return new Price(this.value.plus(other.value));
  }

  /** Readable decimal string without exponent notation, e.g. "97543.21". */
  public toString(): string {
    return this.value.toFixed();
  }

  public toJSON(): string {
    return this.toString();
  }
}
