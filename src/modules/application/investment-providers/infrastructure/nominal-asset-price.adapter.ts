import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import type { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';

/** Ассеты без рыночного источника цены: их цена всегда равна номиналу, 1 USD. */
export class NominalAssetPriceAdapter implements IAssetPriceAdapter {
  constructor(public readonly assetTypes: readonly EAssetType[]) {}

  public getPrice(): Promise<Result<Price, Error>> {
    return Promise.resolve(Result.success(Price.fromDecimal('1')?.value));
  }
}
