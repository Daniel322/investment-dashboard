import { Provider } from '@nestjs/common';
import { EventPublisher } from './event.publisher';
import { IEventPublisher } from './event.publisher.interface';

export const eventPublisherProvider: Provider = {
  provide: IEventPublisher,
  useExisting: EventPublisher,
};
