import { Provider } from '@nestjs/common';
import { IEventBus } from '../../application/bus/event-bus.interface';
import { EventBus } from './event-bus';

export const eventBusProvider: Provider = {
  provide: IEventBus,
  useExisting: EventBus,
};
