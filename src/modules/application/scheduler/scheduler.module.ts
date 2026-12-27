import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AssetModule } from '@domain/asset/asset.module';
import { EventModule } from '@domain/event/event.module';
import { InvestmentProvidersModule } from '@application/investment-providers/investment-providers.module';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import {
  IUpdateAssetPricesCommandHandler,
  updateAssetPricesCommandHandlerProvider,
} from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateCryptoPricesCron } from '@application/scheduler/infrastructure/cron/update-crypto-prices.cron';
import { UpdateStockPricesCron } from '@application/scheduler/infrastructure/cron/update-stock-prices.cron';
import { UpdateBondPricesCron } from '@application/scheduler/infrastructure/cron/update-bond-prices.cron';
import { UpdateCashPricesCron } from '@application/scheduler/infrastructure/cron/update-cash-prices.cron';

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
    UpdateBondPricesCron,
    UpdateCashPricesCron,
  ],
  exports: [IUpdateAssetPricesCommandHandler],
})
export class SchedulerModule {}
