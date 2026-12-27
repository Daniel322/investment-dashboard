import { PortfolioItemCreatedEvent } from './portfolio-item.created.event';

describe('PortfolioItemCreatedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds portfolio-item.created with the given data', () => {
    const data = {
      id: 'item-1',
      portfolio_id: 'portfolio-1',
      asset_id: 'asset-1',
      quantity_before: '0',
      quantity_after: '0.5',
      quantity_delta: '0.5',
      price: 10050000000,
      price_source: 'user' as const,
      price_updated_at: now,
      purchased_at: now,
    };

    const event = new PortfolioItemCreatedEvent(data);

    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.created',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
      created_at: now,
    });
  });

  it('omits purchased_at when the purchase date is not given', () => {
    const { purchased_at: _purchasedAt, ...data } = {
      id: 'item-1',
      portfolio_id: 'portfolio-1',
      asset_id: 'asset-1',
      quantity_before: '0',
      quantity_after: '0.5',
      quantity_delta: '0.5',
      price: 10050000000,
      price_source: 'market' as const,
      price_updated_at: now,
      purchased_at: now,
    };

    const event = new PortfolioItemCreatedEvent(data);

    expect(event.toRecord().data).not.toHaveProperty('purchased_at');
  });
});
