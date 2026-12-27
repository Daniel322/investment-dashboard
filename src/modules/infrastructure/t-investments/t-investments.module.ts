import { Module } from '@nestjs/common';
import { ITInvestmentsService } from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter';
import {
  ITInvestmentsAssetPriceAdapter,
  tInvestmentsAssetPriceAdapterProvider,
} from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter.provider';
import { TInvestmentsController } from '@infrastructure/t-investments/infrastructure/controllers/t-investments.controller';
import { tInvestRestApiProvider } from '@infrastructure/t-investments/infrastructure/services/t-investments.rest-client.provider';
import { TInvestmentsService } from '@infrastructure/t-investments/infrastructure/services/t-investments.service';
import { tInvestmentsServiceProvider } from '@infrastructure/t-investments/infrastructure/services/t-investments.service.provider';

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
