import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { Asset } from '@domain/asset/domain/asset.model';
import type { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { AssetCreatedEvent } from '@domain/asset/application/events/asset-created.event';

@Injectable()
export class CreateAssetCommandHandler implements CommandHandler<
  CreateAssetCommand,
  AssetRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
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

      return await this.createAsset(context, command);
    } finally {
      context.endSection('create-asset.handler.handle');
    }
  }

  /**
   * Сохраняет ассет и событие asset.created в одной транзакции: её открывает и
   * закрывает Transactional, rollback — после неуспешного результата.
   */
  @Transactional()
  private async createAsset(
    context: IContext,
    command: CreateAssetCommand,
  ): Promise<Result<AssetRecord, Error>> {
    const asset = Asset.create({ ...command });
    const saved = await this.assetRepository.save(context, asset.toRecord());
    if (saved.isExceptional()) {
      return Result.fail(saved.exception);
    }

    const published = await this.eventPublisher.publish(
      context,
      new AssetCreatedEvent(saved.value),
    );
    if (published.isExceptional()) {
      return Result.fail(published.exception);
    }

    return saved;
  }
}
