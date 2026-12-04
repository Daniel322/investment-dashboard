import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Asset } from '@domain/asset/domain/asset.model';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { CreateAssetCommand } from '../commands/create-asset.cmd';
import { AssetCreatedEvent } from '../events/asset-created.event';

@Injectable()
export class CreateAssetCommandHandler implements CommandHandler<
  CreateAssetCommand,
  AssetRecord
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  public async handle(
    context: IContext,
    command: CreateAssetCommand,
  ): Promise<Result<AssetRecord, Error>> {
    context.startSection('create-asset.handler.handle');
    try {
      if (command.price.isNegative()) {
        return Result.fail(new AppError('Asset price cannot be negative'));
      }

      const started = await this.database.startTransaction(context);
      if (started.isExceptional()) {
        return Result.fail(started.exception);
      }

      const asset = Asset.create({ ...command });
      const saved = await this.assetRepository.save(context, asset.toRecord());
      if (saved.isExceptional()) {
        await this.database.rollbackTransaction(context);
        return Result.fail(saved.exception);
      }

      const published = await this.eventPublisher.publish(
        context,
        new AssetCreatedEvent(saved.value),
      );
      if (published.isExceptional()) {
        await this.database.rollbackTransaction(context);
        return Result.fail(published.exception);
      }

      const committed = await this.database.commitTransaction(context);
      if (committed.isExceptional()) {
        return Result.fail(committed.exception);
      }

      return Result.success(saved.value);
    } finally {
      context.endSection('create-asset.handler.handle');
    }
  }
}
