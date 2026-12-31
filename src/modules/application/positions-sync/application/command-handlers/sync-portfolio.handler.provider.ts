import { Provider } from '@nestjs/common';
import { SyncPortfolioCommandHandler } from './sync-portfolio.handler';

export const ISyncPortfolioCommandHandler = Symbol(
  'ISyncPortfolioCommandHandler',
);

export const syncPortfolioCommandHandlerProvider: Provider = {
  provide: ISyncPortfolioCommandHandler,
  useExisting: SyncPortfolioCommandHandler,
};
