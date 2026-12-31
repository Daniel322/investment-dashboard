import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { AssetPriceUpdatedEvent } from '../events/asset-price-updated.event';
import { SetAssetPriceCommand } from '../commands/set-asset-price.cmd';
import { SetAssetPriceCommandHandler } from './set-asset-price.handler';

describe('SetAssetPriceCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');

  let findById: jest.MockedFunction<IAssetRepository['findById']>;
  let publish: jest.MockedFunction<IEventPublisher['publish']>;
  let handler: SetAssetPriceCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    findById = jest.fn().mockResolvedValue(Result.success(createAsset()));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    handler = new SetAssetPriceCommandHandler(repositoryFake({ findById }), {
      publish,
    });
  });

  it('publishes the manual event and returns the re-read record', async () => {
    const applied = createAsset({ price: 1250000000 });
    findById
      .mockResolvedValueOnce(Result.success(createAsset()))
      .mockResolvedValueOnce(Result.success(applied));

    const result = await handler.handle(context, createCommand());

    // порядок: чтение → публикация → перечитывание
    expect(findById).toHaveBeenCalledTimes(2);
    expect(callOrder(findById, 0)).toBeLessThan(callOrder(publish, 0));
    expect(callOrder(publish, 0)).toBeLessThan(callOrder(findById, 1));
    expect(publish).toHaveBeenCalledTimes(1);
    const event = publish.mock.calls[0]?.[1] as
      AssetPriceUpdatedEvent | undefined;
    expect(event).toBeInstanceOf(AssetPriceUpdatedEvent);
    expect(event?.toRecord()).toEqual({
      id: undefined,
      event: 'asset.price-updated',
      type: 'asset',
      payload_id: 'asset-1',
      data: {
        id: 'asset-1',
        price: 1250000000,
        source: 'manual' as const,
      },
      created_at: now,
    });
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(applied);
  });

  it('refuses a negative price before touching the database', async () => {
    const command = new SetAssetPriceCommand(
      'asset-1',
      Price.fromDecimal('-1').value,
    );

    const result = await handler.handle(context, command);

    expect(findById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Asset price cannot be negative'),
    );
  });

  it('returns NotFoundError when the asset does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Asset asset-1 not found'),
    );
  });

  it('fails when the event cannot be published', async () => {
    publish.mockResolvedValue(Result.fail(new Error('event insert failed')));

    const result = await handler.handle(context, createCommand());

    expect(findById).toHaveBeenCalledTimes(1); // только первое чтение
    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe('event insert failed');
  });

  it('fails when the price did not apply', async () => {
    findById
      .mockResolvedValueOnce(Result.success(createAsset()))
      .mockResolvedValueOnce(Result.success(createAsset())); // старая цена

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe('Price of asset-1 was not applied');
  });

  it('passes the repository error as is', async () => {
    const error = new Error('select failed');
    findById.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(methods: Partial<IAssetRepository>): IAssetRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findBySlug: jest.fn(),
    findByName: jest.fn(),
    findByType: jest.fn(),
    list: jest.fn(),
    search: jest.fn(),
    ...methods,
  } as unknown as IAssetRepository;
}

function createCommand(): SetAssetPriceCommand {
  return new SetAssetPriceCommand('asset-1', Price.fromDecimal('12.5').value);
}

function callOrder(
  mock: { mock: { invocationCallOrder: number[] } },
  index: number,
): number {
  return mock.mock.invocationCallOrder[index] ?? Number.POSITIVE_INFINITY;
}

function createAsset(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Вклад',
    slug: 'deposit',
    type: EAssetType.Deposit,
    price: 100000000,
    rate: 1,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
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
