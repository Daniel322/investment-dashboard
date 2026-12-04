import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Asset } from '@domain/asset/domain/asset.model';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { AssetPriceUpdatedEvent } from '../events/asset-price-updated.event';

@Injectable()
export class AssetPriceUpdatedEventHandler implements CommandHandler<
  AssetPriceUpdatedEvent,
  AssetRecord
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async handle(
    context: IContext,
    event: AssetPriceUpdatedEvent,
  ): Promise<Result<AssetRecord, Error>> {
    context.startSection('asset-price-updated.handler.handle');
    try {
      const started = await this.database.startTransaction(context);
      if (started.isExceptional()) {
        return Result.fail(started.exception);
      }

      const price = Price.fromMinor(event.data.price);
      if (price.isNegative()) {
        await this.database.rollbackTransaction(context);
        return Result.fail(new AppError('Asset price cannot be negative'));
      }

      const found = await this.assetRepository.findById(context, event.data.id);
      if (found.isExceptional()) {
        await this.database.rollbackTransaction(context);
        return Result.fail(found.exception);
      }
      if (found.value === undefined) {
        await this.database.rollbackTransaction(context);
        return Result.fail(new AppError(`Asset ${event.data.id} not found`));
      }

      const asset = Asset.fromRecord(found.value);
      asset.updatePrice(price);
      const saved = await this.assetRepository.save(context, asset.toRecord());
      if (saved.isExceptional()) {
        await this.database.rollbackTransaction(context);
        return Result.fail(saved.exception);
      }

      const committed = await this.database.commitTransaction(context);
      if (committed.isExceptional()) {
        return Result.fail(committed.exception);
      }

      return Result.success(saved.value);
    } finally {
      context.endSection('asset-price-updated.handler.handle');
    }
  }
}
