import { AssetSort } from './asset-sort';
import { ECurrency } from '@domain/asset/domain/e-currency';

/** Страница ассетов, в type, slug или name которых встречается текст. */
export class SearchAssetsQuery {
  constructor(
    public readonly text: string,
    public readonly limit: number,
    public readonly offset: number,
    public readonly sort: AssetSort,
    public readonly currency: ECurrency,
  ) {}
}
