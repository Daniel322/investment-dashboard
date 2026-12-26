import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { Event } from '@domain/event/domain/event.model';
import { PortfolioCreatedEvent } from './portfolio-created.event';

describe('PortfolioCreatedEvent', () => {
  const now = new Date('2024-06-01T00:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('builds portfolio.created for the given portfolio', () => {
    const portfolio = createRecord();

    const event = new PortfolioCreatedEvent(portfolio);

    expect(event).toBeInstanceOf(Event);
    expect(event.toRecord()).toEqual({
      id: undefined,
      event: 'portfolio.created',
      type: 'portfolio',
      payload_id: portfolio.id,
      data: portfolio,
      created_at: now,
    });
  });
});

function createRecord(): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
