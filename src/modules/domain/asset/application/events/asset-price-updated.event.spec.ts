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

  it('builds asset.price-updated with the source in the data', () => {
    const event = new AssetPriceUpdatedEvent(
      'asset-1',
      Price.fromDecimal('975.43').value,
      'adapter',
    );

    expect(event).toBeInstanceOf(Event);
    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'asset.price-updated',
      type: 'asset',
      payload_id: 'asset-1',
      data: {
        id: 'asset-1',
        price: 97543000000,
        source: 'adapter',
      },
      created_at: now,
    });
  });

  it('builds the event with the manual source', () => {
    const event = new AssetPriceUpdatedEvent(
      'asset-1',
      Price.fromDecimal('12.5').value,
      'manual',
    );

    expect(event.toRecord().data).toEqual({
      id: 'asset-1',
      price: 1250000000,
      source: 'manual',
    });
  });

  it('cannot be created without a source', () => {
    const missingSource = undefined as unknown as 'adapter';

    expect(
      () =>
        new AssetPriceUpdatedEvent(
          'asset-1',
          Price.fromDecimal('1').value,
          missingSource,
        ),
    ).toThrow(TypeError);
  });
});
