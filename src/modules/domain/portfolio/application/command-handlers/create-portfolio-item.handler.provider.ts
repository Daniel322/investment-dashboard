import { Provider } from '@nestjs/common';
import { CreatePortfolioItemCommandHandler } from './create-portfolio-item.handler';

export const ICreatePortfolioItemCommandHandler = Symbol(
  'ICreatePortfolioItemCommandHandler',
);

export const createPortfolioItemCommandHandlerProvider: Provider = {
  provide: ICreatePortfolioItemCommandHandler,
  useExisting: CreatePortfolioItemCommandHandler,
};
