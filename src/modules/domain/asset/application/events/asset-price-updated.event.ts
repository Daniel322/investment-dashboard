import { Price } from '@common/value-objects/price';
import { Event } from '@domain/event/domain/event.model';

export type AssetPriceUpdatedData = {
  id: string;
  /** Price in USD, integer cents (1/100 USD). */
  price: number;
};

export class AssetPriceUpdatedEvent extends Event<AssetPriceUpdatedData> {
  constructor(id: string, price: Price) {
    super({
      event: 'asset.price-updated',
      type: 'asset',
      payload_id: id,
      data: { id, price: price.minor },
    });
  }
}
