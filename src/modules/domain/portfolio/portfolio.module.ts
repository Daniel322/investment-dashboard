import { Module } from '@nestjs/common';
import { EventModule } from '@domain/event/event.module';
import { CreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler';
import { createPortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler';
import { deletePortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler';
import { updatePortfolioCommandHandlerProvider } from '@domain/portfolio/application/command-handlers/update-portfolio.handler.provider';
import { GetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler';
import { getPortfolioQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler';
import { getPortfolioTreeQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler';
import { listPortfoliosQueryHandlerProvider } from '@domain/portfolio/application/query-handlers/list-portfolios.handler.provider';
import { PortfolioController } from '@domain/portfolio/infrastructure/controllers/portfolio.controller';
import { PortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { portfolioRepositoryProvider } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.provider';

@Module({
  imports: [EventModule],
  controllers: [PortfolioController],
  providers: [
    PortfolioRepository,
    portfolioRepositoryProvider,
    CreatePortfolioCommandHandler,
    createPortfolioCommandHandlerProvider,
    UpdatePortfolioCommandHandler,
    updatePortfolioCommandHandlerProvider,
    DeletePortfolioCommandHandler,
    deletePortfolioCommandHandlerProvider,
    GetPortfolioQueryHandler,
    getPortfolioQueryHandlerProvider,
    ListPortfoliosQueryHandler,
    listPortfoliosQueryHandlerProvider,
    GetPortfolioTreeQueryHandler,
    getPortfolioTreeQueryHandlerProvider,
  ],
  exports: [IPortfolioRepository],
})
export class PortfolioModule {}
