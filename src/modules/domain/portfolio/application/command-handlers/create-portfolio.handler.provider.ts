import { Provider } from '@nestjs/common';
import { CreatePortfolioCommandHandler } from './create-portfolio.handler';

export const ICreatePortfolioCommandHandler = Symbol(
  'ICreatePortfolioCommandHandler',
);

export const createPortfolioCommandHandlerProvider: Provider = {
  provide: ICreatePortfolioCommandHandler,
  useExisting: CreatePortfolioCommandHandler,
};
