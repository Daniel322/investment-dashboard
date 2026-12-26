import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { Event } from '@domain/event/domain/event.model';

/** Несёт снимок удаляемого баланса: после удаления записи его не достать. */
export class PortfolioDeletedEvent extends Event<PortfolioRecord> {
  constructor(portfolio: PortfolioRecord) {
    super({
      event: 'portfolio.deleted',
      type: 'portfolio',
      payload_id: portfolio.id,
      data: portfolio,
    });
  }
}
