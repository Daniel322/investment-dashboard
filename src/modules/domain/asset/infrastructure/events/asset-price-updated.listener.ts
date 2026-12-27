import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Context } from '@common/context/context';
import { AssetPriceUpdatedEventHandler } from '@domain/asset/application/event-handlers/asset-price-updated.handler';
import { IAssetPriceUpdatedEventHandler } from '@domain/asset/application/event-handlers/asset-price-updated.handler.provider';
import {
  ASSET_PRICE_UPDATED_EVENT,
  AssetPriceUpdatedEvent,
} from '@domain/asset/application/events/asset-price-updated.event';

/**
 * Применяет событие asset.price-updated к цене ассета.
 *
 * Каждое событие обрабатывается в своём контексте, как тик крона или HTTP-запрос.
 * Исключительный результат обработчика только логируется: событие уже в
 * хранилище, а цену ассета догонит следующий тик.
 */
@Injectable()
export class AssetPriceUpdatedListener {
  private readonly logger = new Logger(AssetPriceUpdatedListener.name);

  constructor(
    @Inject(IAssetPriceUpdatedEventHandler)
    private readonly handler: AssetPriceUpdatedEventHandler,
  ) {}

  @OnEvent(ASSET_PRICE_UPDATED_EVENT)
  public async onPriceUpdated(event: AssetPriceUpdatedEvent): Promise<void> {
    const context = new Context(randomUUID());
    const result = await this.handler.handle(context, event);
    if (result.isExceptional()) {
      this.logger.error(
        `Price of ${event.payloadId} was not applied: ${result.exception.message}`,
        result.exception.stack,
      );
    }
  }
}
