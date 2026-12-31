import { Provider } from '@nestjs/common';
import { GetAssetHistoryQueryHandler } from './get-asset-history.handler';

export const IGetAssetHistoryQueryHandler = Symbol(
  'IGetAssetHistoryQueryHandler',
);

export const getAssetHistoryQueryHandlerProvider: Provider = {
  provide: IGetAssetHistoryQueryHandler,
  useExisting: GetAssetHistoryQueryHandler,
};
