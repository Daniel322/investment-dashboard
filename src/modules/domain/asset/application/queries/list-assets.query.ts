import { AssetSort } from './asset-sort';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { ECurrency } from '@domain/asset/domain/e-currency';

/** Страница списка ассетов, возможно только одного типа, в валюте ответа. */
export class ListAssetsQuery {
  constructor(
    public readonly type: EAssetType | undefined,
    public readonly limit: number,
    public readonly offset: number,
    public readonly sort: AssetSort,
    public readonly currency: ECurrency,
  ) {}
}
