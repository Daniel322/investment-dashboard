import { Provider } from '@nestjs/common';
import { IBybitAssetPriceAdapter } from '@infrastructure/bybit/infrastructure/adapters/bybit-asset-price.adapter.provider';
import { ITInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter.provider';
import type { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';
import { IAssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters.interface';
import { AssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters';
import { NominalAssetPriceAdapter } from './nominal-asset-price.adapter';

/** Источники цен, которые собираются в фабрику. Новый источник добавляется здесь. */
export const assetPriceAdaptersProvider: Provider = {
  provide: IAssetPriceAdapters,
  useFactory: (...adapters: IAssetPriceAdapter[]) =>
    new AssetPriceAdapters(adapters),
  inject: [
    IBybitAssetPriceAdapter,
    ITInvestmentsAssetPriceAdapter,
    NominalAssetPriceAdapter,
  ],
};
