import { Module } from '@nestjs/common';
import { AssetModule } from '@domain/asset/asset.module';
import { EventModule } from '@domain/event/event.module';
import { CreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler';
import { createPortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler';
import { deletePortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler';
import { updatePortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/update-portfolio.handler.provider';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { createPortfolioItemCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { deletePortfolioItemCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { updatePortfolioItemCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { GetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler';
import { getPortfolioQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler';
import { getPortfolioTreeQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler';
import { listPortfoliosQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/list-portfolios.handler.provider';
import { GetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler';
import { getPortfolioItemQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler.provider';
import { ListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler';
import { listPortfolioItemsQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler.provider';
import { GetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler';
import { getBalancesQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-balances.handler.provider';
import { PortfolioController } from '@domain/portfolio/infrastructure/controllers/portfolio.controller';
import { PortfolioItemController } from '@domain/portfolio/infrastructure/controllers/portfolio-item.controller';
import { PortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { portfolioRepositoryProvider } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.provider';
import { PortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { portfolioItemRepositoryProvider } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.provider';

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
    GetBalancesQueryHandler,
    getBalancesQueryHandlerProvider,
  ],
  exports: [
    IPortfolioRepository,
    IPortfolioItemRepository,
    ICreatePortfolioItemCommandHandler,
    IUpdatePortfolioItemCommandHandler,
    IDeletePortfolioItemCommandHandler,
  ],
})
export class PortfolioModule {}
