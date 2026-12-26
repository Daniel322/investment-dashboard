import { Module } from '@nestjs/common';
import { EventModule } from '@domain/event/event.module';
import { CreatePortfolioCommandHandler } from './application/command-handlers/create-portfolio.handler';
import {
  createPortfolioCommandHandlerProvider,
  ICreatePortfolioCommandHandler,
} from './application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from './application/command-handlers/delete-portfolio.handler';
import {
  deletePortfolioCommandHandlerProvider,
  IDeletePortfolioCommandHandler,
} from './application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from './application/command-handlers/update-portfolio.handler';
import {
  IUpdatePortfolioCommandHandler,
  updatePortfolioCommandHandlerProvider,
} from './application/command-handlers/update-portfolio.handler.provider';
import { GetPortfolioQueryHandler } from './application/query-handlers/get-portfolio.handler';
import {
  getPortfolioQueryHandlerProvider,
  IGetPortfolioQueryHandler,
} from './application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from './application/query-handlers/get-portfolio-tree.handler';
import {
  getPortfolioTreeQueryHandlerProvider,
  IGetPortfolioTreeQueryHandler,
} from './application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from './application/query-handlers/list-portfolios.handler';
import {
  IListPortfoliosQueryHandler,
  listPortfoliosQueryHandlerProvider,
} from './application/query-handlers/list-portfolios.handler.provider';
import { PortfolioController } from './infrastructure/controllers/portfolio.controller';
import { PortfolioRepository } from './infrastructure/repositories/portfolio.repository';
import { IPortfolioRepository } from './infrastructure/repositories/portfolio.repository.interface';
import { portfolioRepositoryProvider } from './infrastructure/repositories/portfolio.repository.provider';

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
