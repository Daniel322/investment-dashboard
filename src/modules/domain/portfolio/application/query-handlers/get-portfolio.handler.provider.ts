import { Provider } from '@nestjs/common';
import { GetPortfolioQueryHandler } from './get-portfolio.handler';

export const IGetPortfolioQueryHandler = Symbol('IGetPortfolioQueryHandler');

export const getPortfolioQueryHandlerProvider: Provider = {
  provide: IGetPortfolioQueryHandler,
  useExisting: GetPortfolioQueryHandler,
};
