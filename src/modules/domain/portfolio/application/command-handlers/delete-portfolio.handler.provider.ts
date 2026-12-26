import { Provider } from '@nestjs/common';
import { DeletePortfolioCommandHandler } from './delete-portfolio.handler';

export const IDeletePortfolioCommandHandler = Symbol(
  'IDeletePortfolioCommandHandler',
);

export const deletePortfolioCommandHandlerProvider: Provider = {
  provide: IDeletePortfolioCommandHandler,
  useExisting: DeletePortfolioCommandHandler,
};
