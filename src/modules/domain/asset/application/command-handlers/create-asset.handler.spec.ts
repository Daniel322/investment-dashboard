import { randomUUID } from 'node:crypto';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { AssetCreatedEvent } from '@domain/asset/application/events/asset-created.event';
import { CreateAssetCommandHandler } from './create-asset.handler';

jest.mock('node:crypto', () => ({
  randomUUID: jest.fn(),
}));

describe('CreateAssetCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');
  const assetId = 'asset-1';

  let save: jest.MockedFunction<IAssetRepository['save']>;
  let publish: jest.MockedFunction<IEventPublisher['publish']>;
  let startTransaction: jest.MockedFunction<
    IDatabaseConnection['startTransaction']
  >;
  let commitTransaction: jest.MockedFunction<
    IDatabaseConnection['commitTransaction']
  >;
  let rollbackTransaction: jest.MockedFunction<
    IDatabaseConnection['rollbackTransaction']
  >;
  let handler: CreateAssetCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    (randomUUID as jest.Mock).mockReturnValue(assetId);

    save = jest.fn().mockResolvedValue(Result.success(createRecord()));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new CreateAssetCommandHandler(
      {
        save,
        findById: jest.fn(),
        findByIds: jest.fn(),
        findBySlug: jest.fn(),
        findByName: jest.fn(),
        findByType: jest.fn(),
        list: jest.fn(),
        search: jest.fn(),
      },
      {
        query: jest.fn(),
        startTransaction,
        commitTransaction,
        rollbackTransaction,
      },
      { publish },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('saves the asset and writes asset.created in one transaction', async () => {
    const command = createCommand();
    const stored = createRecord();

    const result = await handler.handle(context, command);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(save).toHaveBeenCalledWith(context, {
      id: assetId,
      name: command.name,
      slug: command.slug.toString(),
      type: command.type,
      price: command.price.minor,
      rate: command.rate,
      created_at: now,
      updated_at: now,
    });
    expect(publishedEvent(publish).toRecord()).toEqual({
      id: undefined,
      event: 'asset.created',
      type: 'asset',
      payload_id: stored.id,
      data: stored,
      created_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(startTransaction)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('returns the error and touches nothing when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the asset cannot be saved', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back the asset when the event cannot be written', async () => {
    const error = new Error('event insert failed');
    publish.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the original error when the rollback also fails', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));
    rollbackTransaction.mockResolvedValue(
      Result.fail(new Error('rollback failed')),
    );

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the error when the transaction cannot be committed', async () => {
    const error = new Error('commit failed');
    commitTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns an error when the price is negative', async () => {
    const command = new CreateAssetCommand(
      'Bitcoin',
      Slug.fromRecord('bitcoin'),
      EAssetType.Crypto,
      Price.fromMinor(-10000),
      1,
    );

    const result = await handler.handle(context, command);

    expect(startTransaction).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Asset price cannot be negative'),
    );
  });
});

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): AssetCreatedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof AssetCreatedEvent)) {
    throw new Error('Expected AssetCreatedEvent to be published');
  }

  return event;
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

function createCommand(): CreateAssetCommand {
  return new CreateAssetCommand(
    'Bitcoin',
    Slug.fromRecord('bitcoin'),
    EAssetType.Crypto,
    Price.fromMinor(10000),
    1,
  );
}

function createRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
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
