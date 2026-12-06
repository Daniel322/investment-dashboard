import { Provider } from '@nestjs/common';
import { ListAssetsQueryHandler } from './list-assets.handler';

export const IListAssetsQueryHandler = Symbol('IListAssetsQueryHandler');

export const listAssetsQueryHandlerProvider: Provider = {
  provide: IListAssetsQueryHandler,
  useExisting: ListAssetsQueryHandler,
};
