import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { Event } from '../../domain/event.model';
import { EventRecord } from '../../domain/event.record';
import { IEventRepository } from '../../infrastructure/repositories/event.repository.interface';
import { EventPublisher } from './event.publisher';

describe('EventPublisher', () => {
  let context: IContext;
  let save: jest.MockedFunction<IEventRepository['save']>;
  let publisher: EventPublisher;

  beforeEach(() => {
    context = createContext();
    save = jest.fn();
    publisher = new EventPublisher({
      save,
      findByPayload: jest.fn(),
      findByEvent: jest.fn(),
    });
  });

  it('writes the event to the feed in the caller context', async () => {
    const event = createEvent();
    const stored: EventRecord = { ...event.toRecord(), id: 1 };
    save.mockResolvedValue(Result.success(stored));

    const result = await publisher.publish(context, event);

    expect(save).toHaveBeenCalledWith(context, event.toRecord());
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('returns the repository error', async () => {
    const error = new Error('insert failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await publisher.publish(context, createEvent());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function createEvent(): Event {
  return Event.create({
    event: 'asset.created',
    type: 'asset',
    payload_id: 'asset-1',
    data: { price: 100 },
  });
}

function createContext(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}
