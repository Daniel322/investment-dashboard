import { Provider } from '@nestjs/common';
import { BybitAssetPriceAdapter } from './bybit-asset-price.adapter';

export const IBybitAssetPriceAdapter = Symbol('IBybitAssetPriceAdapter');

export const bybitAssetPriceAdapterProvider: Provider = {
  provide: IBybitAssetPriceAdapter,
  useExisting: BybitAssetPriceAdapter,
};
