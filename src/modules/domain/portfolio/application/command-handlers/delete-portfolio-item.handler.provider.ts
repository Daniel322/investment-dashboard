import { Provider } from '@nestjs/common';
import { DeletePortfolioItemCommandHandler } from './delete-portfolio-item.handler';

export const IDeletePortfolioItemCommandHandler = Symbol(
  'IDeletePortfolioItemCommandHandler',
);

export const deletePortfolioItemCommandHandlerProvider: Provider = {
  provide: IDeletePortfolioItemCommandHandler,
  useExisting: DeletePortfolioItemCommandHandler,
};
