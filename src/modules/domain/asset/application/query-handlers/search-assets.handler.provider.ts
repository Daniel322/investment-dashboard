import { Provider } from '@nestjs/common';
import { SearchAssetsQueryHandler } from './search-assets.handler';

export const ISearchAssetsQueryHandler = Symbol('ISearchAssetsQueryHandler');

export const searchAssetsQueryHandlerProvider: Provider = {
  provide: ISearchAssetsQueryHandler,
  useExisting: SearchAssetsQueryHandler,
};
