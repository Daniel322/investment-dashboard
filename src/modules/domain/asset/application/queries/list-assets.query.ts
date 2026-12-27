import { AssetSort } from './asset-sort';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

/** Страница списка ассетов, возможно только одного типа. */
export class ListAssetsQuery {
  constructor(
    public readonly type: EAssetType | undefined,
    public readonly limit: number,
    public readonly offset: number,
    public readonly sort: AssetSort,
  ) {}
}
