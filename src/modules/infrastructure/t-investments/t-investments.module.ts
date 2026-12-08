import { Module } from '@nestjs/common';
import { ITInvestmentsService } from './application/t-investments.service.interface';
import { TInvestmentsAssetPriceAdapter } from './infrastructure/adapters/t-investments-asset-price.adapter';
import {
  ITInvestmentsAssetPriceAdapter,
  tInvestmentsAssetPriceAdapterProvider,
} from './infrastructure/adapters/t-investments-asset-price.adapter.provider';
import { TInvestmentsController } from './infrastructure/controllers/t-investments.controller';
import { tInvestRestApiProvider } from './infrastructure/services/t-investments.rest-client.provider';
import { TInvestmentsService } from './infrastructure/services/t-investments.service';
import { tInvestmentsServiceProvider } from './infrastructure/services/t-investments.service.provider';

@Module({
  controllers: [TInvestmentsController],
  providers: [
    tInvestRestApiProvider,
    TInvestmentsService,
    tInvestmentsServiceProvider,
    TInvestmentsAssetPriceAdapter,
    tInvestmentsAssetPriceAdapterProvider,
  ],
  exports: [ITInvestmentsService, ITInvestmentsAssetPriceAdapter],
})
export class TInvestmentsModule {}
