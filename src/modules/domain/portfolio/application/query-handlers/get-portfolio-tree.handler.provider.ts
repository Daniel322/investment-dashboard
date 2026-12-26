import { Provider } from '@nestjs/common';
import { GetPortfolioTreeQueryHandler } from './get-portfolio-tree.handler';

export const IGetPortfolioTreeQueryHandler = Symbol(
  'IGetPortfolioTreeQueryHandler',
);

export const getPortfolioTreeQueryHandlerProvider: Provider = {
  provide: IGetPortfolioTreeQueryHandler,
  useExisting: GetPortfolioTreeQueryHandler,
};
