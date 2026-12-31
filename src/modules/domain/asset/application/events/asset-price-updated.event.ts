import { Price } from '@common/value-objects/price';
import { Event } from '@domain/event/domain/event.model';

/** Имя события: одна константа для издателя и для слушателей @OnEvent. */
export const ASSET_PRICE_UPDATED_EVENT = 'asset.price-updated';

/** Кто привнёс новую цену: рыночный адаптер или ручная установка. */
export type AssetPriceSource = 'adapter' | 'manual';

export type AssetPriceUpdatedData = {
  id: string;
  /** Цена в USD, целые единицы 1e-8 USD. */
  price: number;
  source: AssetPriceSource;
};

export class AssetPriceUpdatedEvent extends Event<AssetPriceUpdatedData> {
  constructor(id: string, price: Price, source: AssetPriceSource) {
    if (source !== 'adapter' && source !== 'manual') {
      throw new TypeError(
        `Price source must be "adapter" or "manual", got ${String(source)}`,
      );
    }

    super({
      event: ASSET_PRICE_UPDATED_EVENT,
      type: 'asset',
      payload_id: id,
      data: { id, price: price.minor, source },
    });
  }
}
