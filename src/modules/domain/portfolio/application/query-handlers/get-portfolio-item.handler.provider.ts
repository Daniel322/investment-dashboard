import { Provider } from '@nestjs/common';
import { GetPortfolioItemQueryHandler } from './get-portfolio-item.handler';

export const IGetPortfolioItemQueryHandler = Symbol(
  'IGetPortfolioItemQueryHandler',
);

export const getPortfolioItemQueryHandlerProvider: Provider = {
  provide: IGetPortfolioItemQueryHandler,
  useExisting: GetPortfolioItemQueryHandler,
};
