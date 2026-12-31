import { Provider } from '@nestjs/common';
import { SetAssetPriceCommandHandler } from './set-asset-price.handler';

export const ISetAssetPriceCommandHandler = Symbol(
  'ISetAssetPriceCommandHandler',
);

export const setAssetPriceCommandHandlerProvider: Provider = {
  provide: ISetAssetPriceCommandHandler,
  useExisting: SetAssetPriceCommandHandler,
};
