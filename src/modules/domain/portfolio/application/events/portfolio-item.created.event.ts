import { PortfolioItemCreatedData } from './portfolio-item.created.data';
import { Event } from '@domain/event/domain/event.model';

export class PortfolioItemCreatedEvent extends Event<PortfolioItemCreatedData> {
  constructor(data: PortfolioItemCreatedData) {
    super({
      event: 'portfolio-item.created',
      type: 'portfolio-item',
      payload_id: data.id,
      data,
    });
  }
}
