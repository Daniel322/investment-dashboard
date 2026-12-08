import { Module } from '@nestjs/common';
import { IBybitService } from './application/bybit.service.interface';
import { BybitAssetPriceAdapter } from './infrastructure/adapters/bybit-asset-price.adapter';
import {
  bybitAssetPriceAdapterProvider,
  IBybitAssetPriceAdapter,
} from './infrastructure/adapters/bybit-asset-price.adapter.provider';
import { BybitController } from './infrastructure/controllers/bybit.controller';
import { BybitService } from './infrastructure/services/bybit.service';
import { bybitServiceProvider } from './infrastructure/services/bybit.service.provider';

@Module({
  controllers: [BybitController],
  providers: [
    BybitService,
    bybitServiceProvider,
    BybitAssetPriceAdapter,
    bybitAssetPriceAdapterProvider,
  ],
  exports: [IBybitService, IBybitAssetPriceAdapter],
})
export class BybitModule {}
