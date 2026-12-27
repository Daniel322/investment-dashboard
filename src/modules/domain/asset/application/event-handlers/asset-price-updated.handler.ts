import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { Asset } from '@domain/asset/domain/asset.model';
import type { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { AssetPriceUpdatedEvent } from '@domain/asset/application/events/asset-price-updated.event';

@Injectable()
export class AssetPriceUpdatedEventHandler implements CommandHandler<
  AssetPriceUpdatedEvent,
  AssetRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  /** Транзакцию открывает и закрывает Transactional: rollback после неуспешного результата. */
  @Transactional()
  public async handle(
    context: IContext,
    event: AssetPriceUpdatedEvent,
  ): Promise<Result<AssetRecord, Error>> {
    context.startSection('asset-price-updated.handler.handle');
    try {
      const price = Price.fromMinor(event.data.price);
      if (price.isNegative()) {
        return Result.fail(new AppError('Asset price cannot be negative'));
      }

      const found = await this.assetRepository.findById(context, event.data.id);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }
      if (found.value === undefined) {
        return Result.fail(new AppError(`Asset ${event.data.id} not found`));
      }

      const asset = Asset.fromRecord(found.value);
      asset.updatePrice(price);

      return await this.assetRepository.save(context, asset.toRecord());
    } finally {
      context.endSection('asset-price-updated.handler.handle');
    }
  }
}
