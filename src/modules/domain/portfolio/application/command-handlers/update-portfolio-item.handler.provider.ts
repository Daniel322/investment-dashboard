import { Provider } from '@nestjs/common';
import { UpdatePortfolioItemCommandHandler } from './update-portfolio-item.handler';

export const IUpdatePortfolioItemCommandHandler = Symbol(
  'IUpdatePortfolioItemCommandHandler',
);

export const updatePortfolioItemCommandHandlerProvider: Provider = {
  provide: IUpdatePortfolioItemCommandHandler,
  useExisting: UpdatePortfolioItemCommandHandler,
};
