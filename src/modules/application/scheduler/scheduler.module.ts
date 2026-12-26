import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AssetModule } from '@domain/asset/asset.module';
import { EventModule } from '@domain/event/event.module';
import { InvestmentProvidersModule } from '@application/investment-providers/investment-providers.module';
import { UpdateAssetPricesCommandHandler } from './application/command-handlers/update-asset-prices.handler';
import {
  IUpdateAssetPricesCommandHandler,
  updateAssetPricesCommandHandlerProvider,
} from './application/command-handlers/update-asset-prices.handler.provider';
import { UpdateCryptoPricesCron } from './infrastructure/cron/update-crypto-prices.cron';
import { UpdateStockPricesCron } from './infrastructure/cron/update-stock-prices.cron';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    InvestmentProvidersModule,
    AssetModule,
    EventModule,
  ],
  providers: [
    UpdateAssetPricesCommandHandler,
    updateAssetPricesCommandHandlerProvider,
    UpdateCryptoPricesCron,
    UpdateStockPricesCron,
  ],
  exports: [IUpdateAssetPricesCommandHandler],
})
export class SchedulerModule {}
