import { Provider } from '@nestjs/common';
import { EventRepository } from './event.repository';
import { IEventRepository } from './event.repository.interface';

export const eventRepositoryProvider: Provider = {
  provide: IEventRepository,
  useExisting: EventRepository,
};
