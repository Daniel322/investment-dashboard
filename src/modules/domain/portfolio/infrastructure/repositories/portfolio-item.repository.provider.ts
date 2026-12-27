import { Provider } from '@nestjs/common';
import { PortfolioItemRepository } from './portfolio-item.repository';
import { IPortfolioItemRepository } from './portfolio-item.repository.interface';

export const portfolioItemRepositoryProvider: Provider = {
  provide: IPortfolioItemRepository,
  useExisting: PortfolioItemRepository,
};
