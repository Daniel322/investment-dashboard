import { Provider } from '@nestjs/common';
import { PortfolioRepository } from './portfolio.repository';
import { IPortfolioRepository } from './portfolio.repository.interface';

export const portfolioRepositoryProvider: Provider = {
  provide: IPortfolioRepository,
  useExisting: PortfolioRepository,
};
