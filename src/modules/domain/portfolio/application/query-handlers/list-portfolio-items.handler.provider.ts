import { Provider } from '@nestjs/common';
import { ListPortfolioItemsQueryHandler } from './list-portfolio-items.handler';

export const IListPortfolioItemsQueryHandler = Symbol(
  'IListPortfolioItemsQueryHandler',
);

export const listPortfolioItemsQueryHandlerProvider: Provider = {
  provide: IListPortfolioItemsQueryHandler,
  useExisting: ListPortfolioItemsQueryHandler,
};
