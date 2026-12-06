import { EventEmitter2 } from '@nestjs/event-emitter';
import { Event } from '@domain/event/domain/event.model';
import { EventBus } from './event-bus';

describe('EventBus', () => {
  let emitAsync: jest.MockedFunction<EventEmitter2['emitAsync']>;
  let bus: EventBus;

  beforeEach(() => {
    emitAsync = jest.fn().mockResolvedValue([]);
    bus = new EventBus({ emitAsync } as unknown as EventEmitter2);
  });

  it('hands the event to the listeners by its name', async () => {
    const event = createEvent();

    await bus.emit(event);

    expect(emitAsync).toHaveBeenCalledTimes(1);
    expect(emitAsync).toHaveBeenCalledWith(event.event, event);
  });

  it('propagates a listener failure to the caller', async () => {
    const error = new Error('listener failed');
    emitAsync.mockRejectedValue(error);

    await expect(bus.emit(createEvent())).rejects.toBe(error);
  });
});

function createEvent(): Event {
  return Event.create({
    event: 'asset.price-updated',
    type: 'asset',
    payload_id: 'asset-1',
    data: { id: 'asset-1', price: 97543 },
  });
}
