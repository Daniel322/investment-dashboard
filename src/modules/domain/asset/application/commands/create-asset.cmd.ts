import { Price } from '@common/value-objects/price';
import { EAssetType } from '../../domain/e-asset-type';

export class CreateAssetCommand {
  constructor(
    public readonly name: string,
    public readonly slug: string,
    public readonly type: EAssetType,
    public readonly price: Price,
    public readonly rate: number,
  ) {}
}
