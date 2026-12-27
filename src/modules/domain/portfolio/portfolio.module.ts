import { Module } from '@nestjs/common';
import { AssetModule } from '@domain/asset/asset.module';
import { EventModule } from '@domain/event/event.module';
import { CreatePortfolioCommandHandler } from './application/command-handlers/create-portfolio.handler';
import { createPortfolioCommandHandlerProvider } from './application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from './application/command-handlers/delete-portfolio.handler';
import { deletePortfolioCommandHandlerProvider } from './application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from './application/command-handlers/update-portfolio.handler';
import { updatePortfolioCommandHandlerProvider } from './application/command-handlers/update-portfolio.handler.provider';
import { CreatePortfolioItemCommandHandler } from './application/command-handlers/create-portfolio-item.handler';
import { createPortfolioItemCommandHandlerProvider } from './application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from './application/command-handlers/delete-portfolio-item.handler';
import { deletePortfolioItemCommandHandlerProvider } from './application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from './application/command-handlers/update-portfolio-item.handler';
import { updatePortfolioItemCommandHandlerProvider } from './application/command-handlers/update-portfolio-item.handler.provider';
import { GetPortfolioQueryHandler } from './application/query-handlers/get-portfolio.handler';
import { getPortfolioQueryHandlerProvider } from './application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from './application/query-handlers/get-portfolio-tree.handler';
import { getPortfolioTreeQueryHandlerProvider } from './application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from './application/query-handlers/list-portfolios.handler';
import { listPortfoliosQueryHandlerProvider } from './application/query-handlers/list-portfolios.handler.provider';
import { GetPortfolioItemQueryHandler } from './application/query-handlers/get-portfolio-item.handler';
import { getPortfolioItemQueryHandlerProvider } from './application/query-handlers/get-portfolio-item.handler.provider';
import { ListPortfolioItemsQueryHandler } from './application/query-handlers/list-portfolio-items.handler';
import { listPortfolioItemsQueryHandlerProvider } from './application/query-handlers/list-portfolio-items.handler.provider';
import { PortfolioController } from './infrastructure/controllers/portfolio.controller';
import { PortfolioItemController } from './infrastructure/controllers/portfolio-item.controller';
import { PortfolioRepository } from './infrastructure/repositories/portfolio.repository';
import { IPortfolioRepository } from './infrastructure/repositories/portfolio.repository.interface';
import { portfolioRepositoryProvider } from './infrastructure/repositories/portfolio.repository.provider';
import { PortfolioItemRepository } from './infrastructure/repositories/portfolio-item.repository';
import { IPortfolioItemRepository } from './infrastructure/repositories/portfolio-item.repository.interface';
import { portfolioItemRepositoryProvider } from './infrastructure/repositories/portfolio-item.repository.provider';

@Module({
  imports: [AssetModule, EventModule],
  controllers: [PortfolioController, PortfolioItemController],
  providers: [
    PortfolioRepository,
    portfolioRepositoryProvider,
    PortfolioItemRepository,
    portfolioItemRepositoryProvider,
    CreatePortfolioCommandHandler,
    createPortfolioCommandHandlerProvider,
    UpdatePortfolioCommandHandler,
    updatePortfolioCommandHandlerProvider,
    DeletePortfolioCommandHandler,
    deletePortfolioCommandHandlerProvider,
    CreatePortfolioItemCommandHandler,
    createPortfolioItemCommandHandlerProvider,
    UpdatePortfolioItemCommandHandler,
    updatePortfolioItemCommandHandlerProvider,
    DeletePortfolioItemCommandHandler,
    deletePortfolioItemCommandHandlerProvider,
    GetPortfolioQueryHandler,
    getPortfolioQueryHandlerProvider,
    ListPortfoliosQueryHandler,
    listPortfoliosQueryHandlerProvider,
    GetPortfolioTreeQueryHandler,
    getPortfolioTreeQueryHandlerProvider,
    GetPortfolioItemQueryHandler,
    getPortfolioItemQueryHandlerProvider,
    ListPortfolioItemsQueryHandler,
    listPortfolioItemsQueryHandlerProvider,
  ],
  exports: [IPortfolioRepository, IPortfolioItemRepository],
})
export class PortfolioModule {}
