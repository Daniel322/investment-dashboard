import { AssetRecord } from '@domain/asset/domain/asset.record';
import { Event } from '@domain/event/domain/event.model';

export class AssetCreatedEvent extends Event<AssetRecord> {
  constructor(asset: AssetRecord) {
    super({
      event: 'asset.created',
      type: 'asset',
      payload_id: asset.id,
      data: asset,
    });
  }
}
