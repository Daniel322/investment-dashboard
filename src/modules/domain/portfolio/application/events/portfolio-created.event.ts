import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { Event } from '@domain/event/domain/event.model';

export class PortfolioCreatedEvent extends Event<PortfolioRecord> {
  constructor(portfolio: PortfolioRecord) {
    super({
      event: 'portfolio.created',
      type: 'portfolio',
      payload_id: portfolio.id,
      data: portfolio,
    });
  }
}
