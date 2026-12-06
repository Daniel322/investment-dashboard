import { Price } from '@common/value-objects/price';
import { Event } from '@domain/event/domain/event.model';

/** Имя события: одна константа для издателя и для слушателей @OnEvent. */
export const ASSET_PRICE_UPDATED_EVENT = 'asset.price-updated';

export type AssetPriceUpdatedData = {
  id: string;
  /** Цена в USD, целые центы (1/100 USD). */
  price: number;
};

export class AssetPriceUpdatedEvent extends Event<AssetPriceUpdatedData> {
  constructor(id: string, price: Price) {
    super({
      event: ASSET_PRICE_UPDATED_EVENT,
      type: 'asset',
      payload_id: id,
      data: { id, price: price.minor },
    });
  }
}
