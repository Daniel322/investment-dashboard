import { Provider } from '@nestjs/common';
import { UpdatePortfolioCommandHandler } from './update-portfolio.handler';

export const IUpdatePortfolioCommandHandler = Symbol(
  'IUpdatePortfolioCommandHandler',
);

export const updatePortfolioCommandHandlerProvider: Provider = {
  provide: IUpdatePortfolioCommandHandler,
  useExisting: UpdatePortfolioCommandHandler,
};
