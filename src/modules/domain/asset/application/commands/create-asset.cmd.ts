import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

export class CreateAssetCommand {
  constructor(
    public readonly name: string,
    public readonly slug: Slug,
    public readonly type: EAssetType,
    public readonly price: Price,
    public readonly rate: number,
  ) {}
}
