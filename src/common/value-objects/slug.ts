import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';

const MAX_LENGTH = 100;
const DEFAULT_QUOTE = 'USDT';
const SLUG_PATTERN = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/**
 * Человекочитаемый идентификатор ассета, пригодный для URL, например "btc" или "ETH".
 *
 * Латиница в любом регистре, цифры и дефисы. Создаётся из внешней строки (REST,
 * база данных) и хранится ровно в том виде, в каком задан. Для криптоассетов slug —
 * это базовая монета, на что и опирается {@link Slug.toTicker}.
 */
export class Slug {
  private constructor(private readonly value: string) {}

  /** Проверяет внешнюю строку, например "btc" или "ETH". */
  public static create(input: string): Result<Slug, Error> {
    if (
      typeof input !== 'string' ||
      input.length === 0 ||
      input.length > MAX_LENGTH ||
      !SLUG_PATTERN.test(input)
    ) {
      return Result.fail(new AppError(`Invalid slug: ${input}`));
    }

    return Result.success(new Slug(input));
  }

  /** Создаёт slug из записи базы данных. */
  public static fromRecord(input: string): Slug {
    const slug = Slug.create(input);
    if (slug.isExceptional()) {
      throw new TypeError(slug.exception.message);
    }

    return slug.value;
  }

  /**
   * Биржевой тикер ассета в заданной валюте котировки.
   *
   * Обе части приводятся к верхнему регистру: "btc" даёт "BTCUSDT".
   */
  public toTicker(quote: string = DEFAULT_QUOTE): string {
    return `${this.value.toUpperCase()}${quote.toUpperCase()}`;
  }

  public toString(): string {
    return this.value;
  }

  public toJSON(): string {
    return this.toString();
  }
}
