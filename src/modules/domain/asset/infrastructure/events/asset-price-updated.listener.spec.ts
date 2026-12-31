import { INestApplication, Logger } from '@nestjs/common';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { Context } from '@common/context/context';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { AssetPriceUpdatedEventHandler } from '@domain/asset/application/event-handlers/asset-price-updated.handler';
import { IAssetPriceUpdatedEventHandler } from '@domain/asset/application/event-handlers/asset-price-updated.handler.provider';
import {
  ASSET_PRICE_UPDATED_EVENT,
  AssetPriceUpdatedEvent,
} from '@domain/asset/application/events/asset-price-updated.event';
import { AssetPriceUpdatedListener } from './asset-price-updated.listener';

describe('AssetPriceUpdatedListener', () => {
  let handle: jest.MockedFunction<AssetPriceUpdatedEventHandler['handle']>;
  let error: jest.SpyInstance;
  let emitter: EventEmitter2;
  let app: INestApplication;

  beforeEach(async () => {
    handle = jest.fn().mockResolvedValue(Result.success(createAsset()));
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        AssetPriceUpdatedListener,
        { provide: IAssetPriceUpdatedEventHandler, useValue: { handle } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    emitter = app.get(EventEmitter2);
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('subscribes to asset.price-updated', () => {
    expect(emitter.listenerCount(ASSET_PRICE_UPDATED_EVENT)).toBe(1);
  });

  it('passes the event to the handler in a fresh context', async () => {
    const event = createEvent();

    await emit(event);

    expect(handle).toHaveBeenCalledTimes(1);
    const [context, passedEvent] = handle.mock.calls[0] ?? [];
    expect(context).toBeInstanceOf(Context);
    expect(context?.requestId).toEqual(expect.any(String));
    expect(passedEvent).toBe(event);
    expect(error).not.toHaveBeenCalled();
  });

  it('uses a new context for every event', async () => {
    await emit(createEvent());
    await emit(createEvent());

    const [firstContext] = handle.mock.calls[0] ?? [];
    const [secondContext] = handle.mock.calls[1] ?? [];
    expect(firstContext).not.toBe(secondContext);
    expect(firstContext?.requestId).not.toBe(secondContext?.requestId);
  });

  it('ignores events of other names', async () => {
    await emitter.emitAsync('asset.created', createEvent());

    expect(handle).not.toHaveBeenCalled();
  });

  it('logs an error when the handler returns an exceptional result', async () => {
    const failure = new Error('commit failed');
    handle.mockResolvedValueOnce(Result.fail(failure));

    await emit(createEvent());

    expect(error).toHaveBeenCalledWith(
      'Price of asset-1 was not applied: commit failed',
      failure.stack,
    );
  });

  async function emit(event: AssetPriceUpdatedEvent): Promise<void> {
    await emitter.emitAsync(ASSET_PRICE_UPDATED_EVENT, event);
  }
});

function createEvent(): AssetPriceUpdatedEvent {
  return new AssetPriceUpdatedEvent(
    'asset-1',
    Price.fromMinor(97543),
    'adapter',
  );
}

function createAsset(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'btc',
    type: EAssetType.Crypto,
    price: 97543,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
