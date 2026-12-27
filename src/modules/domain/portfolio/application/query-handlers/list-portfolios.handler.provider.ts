import { Provider } from '@nestjs/common';
import { ListPortfoliosQueryHandler } from './list-portfolios.handler';

export const IListPortfoliosQueryHandler = Symbol(
  'IListPortfoliosQueryHandler',
);

export const listPortfoliosQueryHandlerProvider: Provider = {
  provide: IListPortfoliosQueryHandler,
  useExisting: ListPortfoliosQueryHandler,
};
