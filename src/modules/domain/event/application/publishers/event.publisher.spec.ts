import { Logger } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { IEventBus } from '@domain/event/application/bus/event-bus.interface';
import { Event } from '@domain/event/domain/event.model';
import { EventRecord } from '@domain/event/domain/event.record';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { EventPublisher } from './event.publisher';

describe('EventPublisher', () => {
  let context: IContext;
  let save: jest.MockedFunction<IEventRepository['save']>;
  let emit: jest.MockedFunction<IEventBus['emit']>;
  let error: jest.SpyInstance;
  let publisher: EventPublisher;

  beforeEach(() => {
    context = createContext();
    save = jest.fn();
    emit = jest.fn().mockResolvedValue(undefined);
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    publisher = new EventPublisher(
      {
        save,
        findByPayload: jest.fn(),
        findByEvent: jest.fn(),
        deleteByPayload: jest.fn(),
      },
      { emit },
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

  it('notifies the listeners with the event after the write', async () => {
    const event = createEvent();
    const stored: EventRecord = { ...event.toRecord(), id: 1 };
    save.mockResolvedValue(Result.success(stored));

    const result = await publisher.publish(context, event);

    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(event);
    expect(callOrder(save)).toBeLessThan(callOrder(emit));
    expect(result.value).toEqual(stored);
  });

  it('does not notify the listeners when the event is not written', async () => {
    save.mockResolvedValue(Result.fail(new Error('insert failed')));

    await publisher.publish(context, createEvent());

    expect(emit).not.toHaveBeenCalled();
  });

  it('keeps the stored event when the listeners fail', async () => {
    const event = createEvent();
    const stored: EventRecord = { ...event.toRecord(), id: 1 };
    const failure = new Error('listener failed');
    save.mockResolvedValue(Result.success(stored));
    emit.mockRejectedValue(failure);

    const result = await publisher.publish(context, event);

    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
    expect(error).toHaveBeenCalledWith(
      'Listeners of asset.created asset-1 failed: listener failed',
      failure.stack,
    );
  });

  it('waits for the listeners before returning', async () => {
    const event = createEvent();
    const stored: EventRecord = { ...event.toRecord(), id: 1 };
    save.mockResolvedValue(Result.success(stored));

    let finishListeners!: () => void;
    let startListeners!: () => void;
    const pending = new Promise<void>((resolve) => {
      finishListeners = resolve;
    });
    const emitting = new Promise<void>((resolve) => {
      startListeners = resolve;
    });
    emit.mockImplementation(() => {
      startListeners();
      return pending;
    });

    let returned = false;
    const publishing = publisher.publish(context, event).then((result) => {
      returned = true;
      return result;
    });

    await emitting;
    expect(returned).toBe(false);

    finishListeners();
    const result = await publishing;

    expect(returned).toBe(true);
    expect(result.value).toEqual(stored);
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

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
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
