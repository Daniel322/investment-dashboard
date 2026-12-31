import { Module } from '@nestjs/common';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';
import { BybitAssetPriceAdapter } from '@infrastructure/bybit/infrastructure/adapters/bybit-asset-price.adapter';
import {
  bybitAssetPriceAdapterProvider,
  IBybitAssetPriceAdapter,
} from '@infrastructure/bybit/infrastructure/adapters/bybit-asset-price.adapter.provider';
import { BybitController } from '@infrastructure/bybit/infrastructure/controllers/bybit.controller';
import { BybitPositionSource } from '@infrastructure/bybit/infrastructure/positions/bybit-position-source';
import { BybitService } from '@infrastructure/bybit/infrastructure/services/bybit.service';
import { bybitServiceProvider } from '@infrastructure/bybit/infrastructure/services/bybit.service.provider';

@Module({
  controllers: [BybitController],
  providers: [
    BybitService,
    bybitServiceProvider,
    BybitAssetPriceAdapter,
    bybitAssetPriceAdapterProvider,
    BybitPositionSource,
  ],
  exports: [IBybitService, IBybitAssetPriceAdapter, BybitPositionSource],
})
export class BybitModule {}
