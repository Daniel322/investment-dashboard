import { Price } from '@common/value-objects/price';
import { Event } from '@domain/event/domain/event.model';
import { AssetPriceUpdatedEvent } from './asset-price-updated.event';

describe('AssetPriceUpdatedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds asset.price-updated with the asset id and price in cents', () => {
    const event = new AssetPriceUpdatedEvent(
      'asset-1',
      Price.fromDecimal('975.43').value,
    );

    expect(event).toBeInstanceOf(Event);
    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'asset.price-updated',
      type: 'asset',
      payload_id: 'asset-1',
      data: { id: 'asset-1', price: 97543 },
      created_at: now,
    });
  });
});
