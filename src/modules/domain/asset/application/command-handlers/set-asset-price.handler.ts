import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import type { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { AssetPriceUpdatedEvent } from '../events/asset-price-updated.event';
import { SetAssetPriceCommand } from '../commands/set-asset-price.cmd';

/**
 * Ручная установка цены актива.
 *
 * Должна вызываться ВНЕ транзакции: запись строки ассета в транзакции
 * обработчика и публикация события оставили бы слушателя ждать блокировку
 * той же строки, а обработчик — ждать слушателя; PostgreSQL зацикливания
 * не видит и запрос повис бы до исчерпания пула. Сам обработчик строку
 * ассета не пишет: слушатель применяет цену в своей транзакции; после
 * публикации ассет перечитывается, и неприменившаяся цена возвращается
 * как ошибка.
 */
@Injectable()
export class SetAssetPriceCommandHandler implements CommandHandler<
  SetAssetPriceCommand,
  AssetRecord
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  public async handle(
    context: IContext,
    command: SetAssetPriceCommand,
  ): Promise<Result<AssetRecord, Error>> {
    context.startSection('set-asset-price.handler.handle');
    try {
      if (command.price.isNegative()) {
        return Result.fail(new AppError('Asset price cannot be negative'));
      }

      const found = await this.assetRepository.findById(context, command.id);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }
      if (found.value === undefined) {
        return Result.fail(new NotFoundError(`Asset ${command.id} not found`));
      }

      const published = await this.eventPublisher.publish(
        context,
        new AssetPriceUpdatedEvent(command.id, command.price, 'manual'),
      );
      if (published.isExceptional()) {
        return Result.fail(published.exception);
      }

      const reapplied = await this.assetRepository.findById(
        context,
        command.id,
      );
      if (reapplied.isExceptional()) {
        return Result.fail(reapplied.exception);
      }
      if (reapplied.value === undefined) {
        return Result.fail(new NotFoundError(`Asset ${command.id} not found`));
      }
      if (reapplied.value.price !== command.price.minor) {
        return Result.fail(
          new AppError(`Price of ${command.id} was not applied`),
        );
      }

      return Result.success(reapplied.value);
    } finally {
      context.endSection('set-asset-price.handler.handle');
    }
  }
}
