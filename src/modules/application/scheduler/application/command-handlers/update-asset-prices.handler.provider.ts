import { Provider } from '@nestjs/common';
import { UpdateAssetPricesCommandHandler } from './update-asset-prices.handler';

export const IUpdateAssetPricesCommandHandler = Symbol(
  'IUpdateAssetPricesCommandHandler',
);

export const updateAssetPricesCommandHandlerProvider: Provider = {
  provide: IUpdateAssetPricesCommandHandler,
  useExisting: UpdateAssetPricesCommandHandler,
};
