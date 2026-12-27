import { PortfolioItemDeletedData } from './portfolio-item.deleted.data';
import { Event } from '@domain/event/domain/event.model';

export class PortfolioItemDeletedEvent extends Event<PortfolioItemDeletedData> {
  constructor(data: PortfolioItemDeletedData) {
    super({
      event: 'portfolio-item.deleted',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
    });
  }
}
