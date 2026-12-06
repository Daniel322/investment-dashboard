import { Module } from '@nestjs/common';
import { EventModule } from '@domain/event/event.module';
import { CreateAssetCommandHandler } from './application/command-handlers/create-asset.handler';
import {
  createAssetCommandHandlerProvider,
  ICreateAssetCommandHandler,
} from './application/command-handlers/create-asset.handler.provider';
import { AssetPriceUpdatedEventHandler } from './application/event-handlers/asset-price-updated.handler';
import {
  assetPriceUpdatedEventHandlerProvider,
  IAssetPriceUpdatedEventHandler,
} from './application/event-handlers/asset-price-updated.handler.provider';
import { ListAssetsQueryHandler } from './application/query-handlers/list-assets.handler';
import {
  IListAssetsQueryHandler,
  listAssetsQueryHandlerProvider,
} from './application/query-handlers/list-assets.handler.provider';
import { SearchAssetsQueryHandler } from './application/query-handlers/search-assets.handler';
import {
  ISearchAssetsQueryHandler,
  searchAssetsQueryHandlerProvider,
} from './application/query-handlers/search-assets.handler.provider';
import { AssetController } from './infrastructure/controllers/asset.controller';
import { AssetPriceUpdatedListener } from './infrastructure/events/asset-price-updated.listener';
import { AssetRepository } from './infrastructure/repositories/asset.repository';
import { IAssetRepository } from './infrastructure/repositories/asset.repository.interface';
import { assetRepositoryProvider } from './infrastructure/repositories/asset.repository.provider';

@Module({
  imports: [EventModule],
  controllers: [AssetController],
  providers: [
    AssetRepository,
    assetRepositoryProvider,
    CreateAssetCommandHandler,
    createAssetCommandHandlerProvider,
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
    ICreateAssetCommandHandler,
    IAssetPriceUpdatedEventHandler,
    IListAssetsQueryHandler,
    ISearchAssetsQueryHandler,
  ],
})
export class AssetModule {}
