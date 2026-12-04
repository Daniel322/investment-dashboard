import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Retry } from '@common/utils/retry';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';
import {
  AssetPriceUpdatedData,
  AssetPriceUpdatedEvent,
} from '@domain/asset/application/events/asset-price-updated.event';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { EventRecord } from '@domain/event/domain/event.record';
import { UpdateAssetPricesCommand } from '../commands/update-asset-prices.cmd';

/** Повторяет только то, что сама ошибка пометила как повторяемое: так работают и Bybit, и база. */
const RETRY = new Retry({ attempts: 3, delayMs: 1_000 });

/** Адаптер, который умеет получать цену ассета своего типа. */
type AssetPriceAdapter = {
  getPrice(
    context: IContext,
    asset: AssetRecord,
  ): Promise<Result<Price, Error>>;
};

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

  /** Адаптеры получения цен по типу ассета. */
  private readonly priceAdapters: ReadonlyMap<EAssetType, AssetPriceAdapter>;

  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IBybitService)
    private readonly bybitService: IBybitService,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {
    this.priceAdapters = new Map<EAssetType, AssetPriceAdapter>([
      [
        EAssetType.Crypto,
        { getPrice: (context, asset) => this.fetchCryptoPrice(context, asset) },
      ],
    ]);
  }

  /**
   * Получает цену каждого ассета заданного типа и записывает по событию на цену.
   *
   * Для типа без адаптера возвращается ошибка, ничего не вызывается. Дальше оба
   * шага best-effort: сбой по одному ассету или событию попадает в результат, а
   * остальные всё равно обрабатываются. События записываются по одному, поэтому
   * записанное до сбоя остаётся в хранилище.
   */
  public async handle(
    context: IContext,
    command: UpdateAssetPricesCommand,
  ): Promise<Result<UpdateAssetPricesResult, Error>> {
    context.startSection(`update-asset-prices.handler.handle.${command.type}`);
    try {
      const priceAdapter = this.priceAdapters.get(command.type);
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
    priceAdapter: AssetPriceAdapter,
  ): Promise<Result<AssetPriceUpdatedEvent, Error>> {
    const price = await priceAdapter.getPrice(context, asset);
    if (price.isExceptional()) {
      return Result.fail(price.exception);
    }

    return Result.success(new AssetPriceUpdatedEvent(asset.id, price.value));
  }

  /** Криптоассет ценится в USDT-паре на Bybit, поэтому слаг — это базовая монета. */
  private fetchCryptoPrice(
    context: IContext,
    asset: AssetRecord,
  ): Promise<Result<Price, Error>> {
    const slug = Slug.create(asset.slug);
    if (slug.isExceptional()) {
      return Promise.resolve(Result.fail(slug.exception));
    }

    return RETRY.run(() =>
      this.bybitService.getPrice(context, slug.value.toTicker()),
    );
  }

  private publish(
    context: IContext,
    event: AssetPriceUpdatedEvent,
  ): Promise<Result<EventRecord<AssetPriceUpdatedData>, Error>> {
    return RETRY.run(() => this.eventPublisher.publish(context, event));
  }
}
