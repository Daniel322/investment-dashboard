import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { ECurrency } from '@domain/asset/domain/e-currency';

/** Все допустимые значения параметра sort: поле или поле с минусом. */
const SORT_VALUES: readonly string[] = Object.values(EAssetSortField).flatMap(
  (field) => [field, `-${field}`],
);

/** Все допустимые значения параметра currency. */
const CURRENCY_VALUES: readonly string[] = Object.values(ECurrency);

/** Страница списка: сколько строк, начиная с какой, и в каком порядке. */
export class AssetPageDto {
  /** Строк на странице, по умолчанию 50. */
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  public readonly limit: number = 50;

  /** Сколько строк пропустить, по умолчанию 0. */
  @IsInt()
  @Min(0)
  @Type(() => Number)
  public readonly offset: number = 0;

  /** Поле сортировки; минус перед полем задаёт порядок по убыванию. */
  @IsIn(SORT_VALUES)
  public readonly sort: string = EAssetSortField.Name;

  /** Валюта ответа: по умолчанию доллары. */
  @IsIn(CURRENCY_VALUES)
  public readonly currency: ECurrency = ECurrency.Usd;
}

/**
 * Разбирает значение параметра sort, например "price" или "-price".
 *
 * Рассчитан на уже проверенное значение: непроверенное — ошибка программиста,
 * поэтому бросается исключение.
 */
export function parseSort(value: string): AssetSort {
  if (!SORT_VALUES.includes(value)) {
    throw new TypeError(`Invalid asset sort: ${value}`);
  }

  const descending = value.startsWith('-');
  const field = descending ? value.slice(1) : value;
  return new AssetSort(field as EAssetSortField, descending);
}
