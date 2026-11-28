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
import { AssetController } from './infrastructure/controllers/asset.controller';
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
  ],
  exports: [
    IAssetRepository,
    ICreateAssetCommandHandler,
    IAssetPriceUpdatedEventHandler,
  ],
})
export class AssetModule {}
