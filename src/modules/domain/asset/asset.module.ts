import { Module } from '@nestjs/common';
import { EventModule } from '@domain/event/event.module';
import { ExchangeRates } from '@domain/asset/application/currency/exchange-rates';
import { IExchangeRates } from '@domain/asset/application/currency/exchange-rates.interface';
import { exchangeRatesProvider } from '@domain/asset/application/currency/exchange-rates.provider';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import {
  createAssetCommandHandlerProvider,
  ICreateAssetCommandHandler,
} from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { SetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler';
import {
  ISetAssetPriceCommandHandler,
  setAssetPriceCommandHandlerProvider,
} from '@domain/asset/application/command-handlers/set-asset-price.handler.provider';
import { AssetPriceUpdatedEventHandler } from '@domain/asset/application/event-handlers/asset-price-updated.handler';
import {
  assetPriceUpdatedEventHandlerProvider,
  IAssetPriceUpdatedEventHandler,
} from '@domain/asset/application/event-handlers/asset-price-updated.handler.provider';
import { ListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler';
import {
  IListAssetsQueryHandler,
  listAssetsQueryHandlerProvider,
} from '@domain/asset/application/query-handlers/list-assets.handler.provider';
import { SearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler';
import {
  ISearchAssetsQueryHandler,
  searchAssetsQueryHandlerProvider,
} from '@domain/asset/application/query-handlers/search-assets.handler.provider';
import { AssetController } from '@domain/asset/infrastructure/controllers/asset.controller';
import { AssetPriceUpdatedListener } from '@domain/asset/infrastructure/events/asset-price-updated.listener';
import { AssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { assetRepositoryProvider } from '@domain/asset/infrastructure/repositories/asset.repository.provider';

@Module({
  imports: [EventModule],
  controllers: [AssetController],
  providers: [
    AssetRepository,
    ExchangeRates,
    exchangeRatesProvider,
    assetRepositoryProvider,
    CreateAssetCommandHandler,
    createAssetCommandHandlerProvider,
    SetAssetPriceCommandHandler,
    setAssetPriceCommandHandlerProvider,
    AssetPriceUpdatedEventHandler,
    assetPriceUpdatedEventHandlerProvider,
    ListAssetsQueryHandler,
    listAssetsQueryHandlerProvider,
    SearchAssetsQueryHandler,
    searchAssetsQueryHandlerProvider,
    AssetPriceUpdatedListener,
  ],
  exports: [
    IAssetRepository,
    IExchangeRates,
    ICreateAssetCommandHandler,
    ISetAssetPriceCommandHandler,
    IAssetPriceUpdatedEventHandler,
    IListAssetsQueryHandler,
    ISearchAssetsQueryHandler,
  ],
})
export class AssetModule {}
