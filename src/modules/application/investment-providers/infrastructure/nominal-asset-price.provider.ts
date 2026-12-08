import { Provider } from '@nestjs/common';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { NominalAssetPriceAdapter } from './nominal-asset-price.adapter';

/** Кэш не имеет рыночного источника цены: его цена всегда равна номиналу. */
const NOMINAL_TYPES = [EAssetType.Cash];

export const nominalAssetPriceProvider: Provider = {
  provide: NominalAssetPriceAdapter,
  useValue: new NominalAssetPriceAdapter(NOMINAL_TYPES),
};
