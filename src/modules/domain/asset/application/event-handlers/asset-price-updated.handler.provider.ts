import { Provider } from '@nestjs/common';
import { AssetPriceUpdatedEventHandler } from './asset-price-updated.handler';

export const IAssetPriceUpdatedEventHandler = Symbol(
  'IAssetPriceUpdatedEventHandler',
);

export const assetPriceUpdatedEventHandlerProvider: Provider = {
  provide: IAssetPriceUpdatedEventHandler,
  useExisting: AssetPriceUpdatedEventHandler,
};
