import { Event } from '@domain/event/domain/event.model';

export type AssetPriceUpdatedData = {
  id: string;
  price: number;
};

export class AssetPriceUpdatedEvent extends Event<AssetPriceUpdatedData> {
  constructor(id: string, price: number) {
    super({
      event: 'asset.price-updated',
      type: 'asset',
      payload_id: id,
      data: { id, price },
    });
  }
}
