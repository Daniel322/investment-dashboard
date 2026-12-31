import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Retry } from '@common/utils/retry';
import type { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';
import { IAssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters.interface';
import {
  AssetPriceUpdatedData,
  AssetPriceUpdatedEvent,
} from '@domain/asset/application/events/asset-price-updated.event';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { EventRecord } from '@domain/event/domain/event.record';
import { UpdateAssetPricesCommand } from '@application/scheduler/application/commands/update-asset-prices.cmd';

/** Повторяет только то, что сама ошибка пометила как повторяемой: так работает база. */
const RETRY = new Retry({ attempts: 3, delayMs: 1_000 });

export type FailedAssetPrice = {
  asset: AssetRecord;
  error: Error;
};

export type UnpublishedAssetEvent = {
  event: AssetPriceUpdatedEvent;
  error: Error;
};

export type UpdateAssetPricesResult = {
  /** Записанные события в порядке ассетов. */
  published: EventRecord<AssetPriceUpdatedData>[];
  /** Ассеты, для которых не удалось получить цену. */
  failedPrices: FailedAssetPrice[];
  /** Цены получены, но событие записать не удалось. */
  unpublishedEvents: UnpublishedAssetEvent[];
};

@Injectable()
export class UpdateAssetPricesCommandHandler implements CommandHandler<
  UpdateAssetPricesCommand,
  UpdateAssetPricesResult
> {
  private readonly logger = new Logger(UpdateAssetPricesCommandHandler.name);

  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IAssetPriceAdapters)
    private readonly priceAdapters: IAssetPriceAdapters,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  /**
   * Получает цену каждого ассета заданного типа и записывает по событию на цену.
   *
   * Адаптер цены выбирается по типу ассета. Для типа без адаптера возвращается
   * ошибка, ничего не вызывается. Дальше оба шага best-effort: сбой по одному
   * ассету или событию попадает в результат, а остальные всё равно
   * обрабатываются. События записываются по одному, поэтому записанное до сбоя
   * остаётся в хранилище.
   */
  public async handle(
    context: IContext,
    command: UpdateAssetPricesCommand,
  ): Promise<Result<UpdateAssetPricesResult, Error>> {
    context.startSection(`update-asset-prices.handler.handle.${command.type}`);
    try {
      const priceAdapter = this.priceAdapters.forType(command.type);
      if (priceAdapter === undefined) {
        return Result.fail(
          new AppError(
            `Not implemented: price adapter for asset type "${command.type}"`,
          ),
        );
      }

      const found = await this.assetRepository.findByType(
        context,
        command.type,
      );
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      const result: UpdateAssetPricesResult = {
        published: [],
        failedPrices: [],
        unpublishedEvents: [],
      };
      const events: AssetPriceUpdatedEvent[] = [];
      for (const asset of found.value) {
        const event = await this.fetchPrice(context, asset, priceAdapter);
        if (event.isExceptional()) {
          result.failedPrices.push({ asset, error: event.exception });
          this.logger.warn(
            `Price of ${asset.name} will not be updated: ${event.exception.message}`,
          );
          continue;
        }

        events.push(event.value);
      }

      for (const event of events) {
        const stored = await this.publish(context, event);
        if (stored.isExceptional()) {
          result.unpublishedEvents.push({ event, error: stored.exception });
          this.logger.warn(
            `Price of ${event.payloadId} was not stored: ${stored.exception.message}`,
          );
          continue;
        }

        result.published.push(stored.value);
      }

      this.logger.log(
        `Asset prices updated for ${command.type}: ` +
          `${result.published.length} events stored, ` +
          `${result.failedPrices.length} prices failed, ` +
          `${result.unpublishedEvents.length} events not stored`,
      );

      return Result.success(result);
    } finally {
      context.endSection(`update-asset-prices.handler.handle.${command.type}`);
    }
  }

  private async fetchPrice(
    context: IContext,
    asset: AssetRecord,
    priceAdapter: IAssetPriceAdapter,
  ): Promise<Result<AssetPriceUpdatedEvent, Error>> {
    const price = await priceAdapter.getPrice(context, asset);
    if (price.isExceptional()) {
      return Result.fail(price.exception);
    }

    return Result.success(
      new AssetPriceUpdatedEvent(asset.id, price.value, 'adapter'),
    );
  }

  private publish(
    context: IContext,
    event: AssetPriceUpdatedEvent,
  ): Promise<Result<EventRecord<AssetPriceUpdatedData>, Error>> {
    return RETRY.run(() => this.eventPublisher.publish(context, event));
  }
}
