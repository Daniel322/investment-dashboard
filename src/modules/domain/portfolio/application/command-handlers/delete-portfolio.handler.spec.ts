import { IContext } from '@common/context/context.interface';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { DeletePortfolioCommand } from '@domain/portfolio/application/commands/delete-portfolio.cmd';
import { PortfolioDeletedEvent } from '@domain/portfolio/application/events/portfolio-deleted.event';
import { DeletePortfolioCommandHandler } from './delete-portfolio.handler';

describe('DeletePortfolioCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');

  let findById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let findDescendantIds: jest.MockedFunction<
    IPortfolioRepository['findDescendantIds']
  >;
  let deleteById: jest.MockedFunction<IPortfolioRepository['deleteById']>;
  let lockTree: jest.MockedFunction<IPortfolioRepository['lockTree']>;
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
  let handler: DeletePortfolioCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    findById = jest.fn().mockResolvedValue(Result.success(createRecord()));
    findDescendantIds = jest.fn().mockResolvedValue(Result.success([]));
    deleteById = jest.fn().mockResolvedValue(Result.success(createRecord()));
    lockTree = jest.fn().mockResolvedValue(Result.success());
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new DeletePortfolioCommandHandler(
      repositoryFake({ findById, findDescendantIds, deleteById, lockTree }),
      databaseFake({
        startTransaction,
        commitTransaction,
        rollbackTransaction,
      }),
      { publish },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('deletes the leaf portfolio and writes portfolio.deleted in one transaction', async () => {
    const stored = createRecord();

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(findById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(findDescendantIds).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(deleteById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(publishedEvent(publish).toRecord()).toEqual({
      id: undefined,
      event: 'portfolio.deleted',
      type: 'portfolio',
      payload_id: stored.id,
      data: stored,
      created_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(lockTree)).toBeLessThan(callOrder(findById));
    expect(callOrder(findById)).toBeLessThan(callOrder(findDescendantIds));
    expect(callOrder(findDescendantIds)).toBeLessThan(callOrder(deleteById));
    expect(callOrder(deleteById)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('missing'),
    );

    expect(findDescendantIds).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio missing not found'),
    );
  });

  it('returns 409 and rolls back when the portfolio has children', async () => {
    findDescendantIds.mockResolvedValue(Result.success(['child-1']));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(deleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new ConflictError('Cannot delete a portfolio with children'),
    );
  });

  it('returns the error and touches nothing when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(lockTree).not.toHaveBeenCalled();
    expect(findById).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the lock cannot be taken', async () => {
    const error = new Error('lock failed');
    lockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(findById).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the portfolio cannot be deleted', async () => {
    const error = new Error('delete failed');
    deleteById.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back the deletion when the event cannot be written', async () => {
    const error = new Error('event insert failed');
    publish.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(
  methods: Partial<IPortfolioRepository>,
): IPortfolioRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    list: jest.fn(),
    deleteById: jest.fn(),
    findDescendantIds: jest.fn(),
    lockTree: jest.fn(),
    ...methods,
  };
}

function databaseFake(
  methods: Partial<IDatabaseConnection>,
): IDatabaseConnection {
  return {
    query: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    ...methods,
  };
}

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): PortfolioDeletedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof PortfolioDeletedEvent)) {
    throw new Error('Expected PortfolioDeletedEvent to be published');
  }

  return event;
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

function createRecord(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-05-01T00:00:00.000Z'),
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
