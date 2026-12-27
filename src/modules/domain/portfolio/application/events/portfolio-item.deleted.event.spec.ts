import { PortfolioItemDeletedEvent } from './portfolio-item.deleted.event';

describe('PortfolioItemDeletedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds portfolio-item.deleted with the given data', () => {
    const data = {
      id: 'item-1',
      portfolio_id: 'portfolio-1',
      asset_id: 'asset-1',
      quantity: '0.5',
    };

    const event = new PortfolioItemDeletedEvent(data);

    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.deleted',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
      created_at: now,
    });
  });
});
