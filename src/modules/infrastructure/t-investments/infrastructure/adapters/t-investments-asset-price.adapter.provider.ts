import { Provider } from '@nestjs/common';
import { TInvestmentsAssetPriceAdapter } from './t-investments-asset-price.adapter';

export const ITInvestmentsAssetPriceAdapter = Symbol(
  'ITInvestmentsAssetPriceAdapter',
);

export const tInvestmentsAssetPriceAdapterProvider: Provider = {
  provide: ITInvestmentsAssetPriceAdapter,
  useExisting: TInvestmentsAssetPriceAdapter,
};
