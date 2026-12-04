import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BybitModule } from '@infrastructure/bybit/bybit.module';
import { AssetModule } from '@domain/asset/asset.module';
import { EventModule } from '@domain/event/event.module';
import { UpdateAssetPricesCommandHandler } from './application/command-handlers/update-asset-prices.handler';
import {
  IUpdateAssetPricesCommandHandler,
  updateAssetPricesCommandHandlerProvider,
} from './application/command-handlers/update-asset-prices.handler.provider';
import { UpdateCryptoPricesCron } from './infrastructure/cron/update-crypto-prices.cron';

@Module({
  imports: [ScheduleModule.forRoot(), BybitModule, AssetModule, EventModule],
  providers: [
    UpdateAssetPricesCommandHandler,
    updateAssetPricesCommandHandlerProvider,
    UpdateCryptoPricesCron,
  ],
  exports: [IUpdateAssetPricesCommandHandler],
})
export class SchedulerModule {}
