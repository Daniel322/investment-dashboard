import { PortfolioItemUpdatedData } from './portfolio-item.updated.data';
import { Event } from '@domain/event/domain/event.model';

export class PortfolioItemUpdatedEvent extends Event<PortfolioItemUpdatedData> {
  constructor(data: PortfolioItemUpdatedData) {
    super({
      event: 'portfolio-item.updated',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
    });
  }
}
