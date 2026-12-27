import { PortfolioItemUpdatedEvent } from './portfolio-item.updated.event';

describe('PortfolioItemUpdatedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds portfolio-item.updated with the given data', () => {
    const data = {
      id: 'item-1',
      portfolio_id: 'portfolio-1',
      asset_id: 'asset-1',
      quantity_before: '0.5',
      quantity_after: '1',
      quantity_delta: '0.5',
      price: 10050000000,
      price_source: 'market' as const,
      price_updated_at: now,
    };

    const event = new PortfolioItemUpdatedEvent(data);

    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.updated',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
      created_at: now,
    });
  });
});
