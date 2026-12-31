import { Module } from '@nestjs/common';
import { BybitModule } from '@infrastructure/bybit/bybit.module';
import { TInvestmentsModule } from '@infrastructure/t-investments/t-investments.module';
import { IAssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters.interface';
import { assetPriceAdaptersProvider } from '@application/investment-providers/infrastructure/asset-price-adapters.provider';
import { IPositionSources } from '@application/investment-providers/application/position-source.interface';
import { positionSourcesProvider } from '@application/investment-providers/infrastructure/position-sources.provider';

/**
 * Единственное место, где встречаются источники цен и их потребители: импортирует
 * модули провайдеров, собирает адаптеры в фабрику и отдаёт её остальным.
 */
@Module({
  imports: [BybitModule, TInvestmentsModule],
  providers: [assetPriceAdaptersProvider, positionSourcesProvider],
  exports: [IAssetPriceAdapters, IPositionSources],
})
export class InvestmentProvidersModule {}
