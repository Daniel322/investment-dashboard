import { Module } from '@nestjs/common';
import { AssetModule } from '@domain/asset/asset.module';
import { DatabaseModule } from '@infrastructure/database/database.module';
import { HistoryRepository } from '@application/history/infrastructure/repositories/history.repository';
import { IHistoryRepository } from '@application/history/infrastructure/repositories/history.repository.interface';
import { historyRepositoryProvider } from '@application/history/infrastructure/repositories/history.repository.provider';
import { GetAssetHistoryQueryHandler } from '@application/history/application/query-handlers/get-asset-history.handler';
import { getAssetHistoryQueryHandlerProvider } from '@application/history/application/query-handlers/get-asset-history.handler.provider';
import { HistoryController } from '@application/history/infrastructure/controllers/history.controller';

/**
 * История цены актива: читает события asset.price-updated из events,
 * агрегирует по часу и дню на стороне базы и отдаёт свечи для графика.
 */
@Module({
  imports: [DatabaseModule, AssetModule],
  controllers: [HistoryController],
  providers: [
    HistoryRepository,
    historyRepositoryProvider,
    GetAssetHistoryQueryHandler,
    getAssetHistoryQueryHandlerProvider,
  ],
  exports: [IHistoryRepository],
})
export class HistoryModule {}
