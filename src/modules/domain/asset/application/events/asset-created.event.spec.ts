import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { Event } from '@domain/event/domain/event.model';
import { AssetCreatedEvent } from './asset-created.event';

describe('AssetCreatedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds asset.created for the given asset', () => {
    const asset = createRecord();

    const event = new AssetCreatedEvent(asset);

    expect(event).toBeInstanceOf(Event);
    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'asset.created',
      type: 'asset',
      payload_id: asset.id,
      data: asset,
      created_at: now,
    });
  });
});

function createRecord(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
