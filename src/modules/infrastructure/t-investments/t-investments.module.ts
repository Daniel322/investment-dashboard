import { Module } from '@nestjs/common';
import { ITInvestmentsService } from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter';
import {
  ITInvestmentsAssetPriceAdapter,
  tInvestmentsAssetPriceAdapterProvider,
} from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter.provider';
import { TInvestmentsController } from '@infrastructure/t-investments/infrastructure/controllers/t-investments.controller';
import { TInvestmentsPositionSource } from '@infrastructure/t-investments/infrastructure/positions/t-investments-position-source';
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
    TInvestmentsPositionSource,
  ],
  exports: [
    ITInvestmentsService,
    ITInvestmentsAssetPriceAdapter,
    TInvestmentsPositionSource,
  ],
})
export class TInvestmentsModule {}
