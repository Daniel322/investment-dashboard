import { Module } from '@nestjs/common';
import { InvestmentProvidersModule } from '@application/investment-providers/investment-providers.module';
import { AssetModule } from '@domain/asset/asset.module';
import { PortfolioModule } from '@domain/portfolio/portfolio.module';
import { SyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler';
import {
  ISyncPortfolioCommandHandler,
  syncPortfolioCommandHandlerProvider,
} from '@application/positions-sync/application/command-handlers/sync-portfolio.handler.provider';

/**
 * Сверка привязанных балансов с их источниками позиций: обработчик тянет записи
 * счёта из реестра источников и заводит или правит ассеты и элементы через
 * обработчики соответствующих модулей.
 */
@Module({
  imports: [PortfolioModule, AssetModule, InvestmentProvidersModule],
  providers: [SyncPortfolioCommandHandler, syncPortfolioCommandHandlerProvider],
  exports: [ISyncPortfolioCommandHandler],
})
export class PositionsSyncModule {}
