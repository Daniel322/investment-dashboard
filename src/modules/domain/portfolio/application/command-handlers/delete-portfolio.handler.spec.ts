import { IContext } from '@common/context/context.interface';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { DeletePortfolioCommand } from '@domain/portfolio/application/commands/delete-portfolio.cmd';
import { PortfolioDeletedEvent } from '@domain/portfolio/application/events/portfolio-deleted.event';
import { DeletePortfolioCommandHandler } from './delete-portfolio.handler';

describe('DeletePortfolioCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');

  let portfolioFindById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let portfolioFindDescendantIds: jest.MockedFunction<
    IPortfolioRepository['findDescendantIds']
  >;
  let portfolioDeleteById: jest.MockedFunction<
    IPortfolioRepository['deleteById']
  >;
  let portfolioLockTree: jest.MockedFunction<IPortfolioRepository['lockTree']>;
  let itemFindByPortfolio: jest.MockedFunction<
    IPortfolioItemRepository['findByPortfolio']
  >;
  let eventDeleteByPayload: jest.MockedFunction<
    IEventRepository['deleteByPayload']
  >;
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

    portfolioFindById = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    portfolioFindDescendantIds = jest
      .fn()
      .mockResolvedValue(Result.success([]));
    portfolioDeleteById = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    portfolioLockTree = jest.fn().mockResolvedValue(Result.success());
    itemFindByPortfolio = jest.fn().mockResolvedValue(Result.success([]));
    eventDeleteByPayload = jest.fn().mockResolvedValue(Result.success(2));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new DeletePortfolioCommandHandler(
      portfolioFake({
        findById: portfolioFindById,
        findDescendantIds: portfolioFindDescendantIds,
        deleteById: portfolioDeleteById,
        lockTree: portfolioLockTree,
      }),
      itemFake({ findByPortfolio: itemFindByPortfolio }),
      eventFake({ deleteByPayload: eventDeleteByPayload }),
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
    expect(portfolioFindById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(portfolioFindDescendantIds).toHaveBeenCalledWith(
      context,
      'portfolio-1',
    );
    expect(itemFindByPortfolio).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(portfolioDeleteById).toHaveBeenCalledWith(context, 'portfolio-1');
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
    expect(callOrder(portfolioLockTree)).toBeLessThan(
      callOrder(portfolioFindById),
    );
    expect(callOrder(portfolioFindById)).toBeLessThan(
      callOrder(portfolioFindDescendantIds),
    );
    expect(callOrder(portfolioFindDescendantIds)).toBeLessThan(
      callOrder(itemFindByPortfolio),
    );
    expect(callOrder(itemFindByPortfolio)).toBeLessThan(
      callOrder(portfolioDeleteById),
    );
    expect(callOrder(portfolioDeleteById)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('clears the history of every item and writes its deletion before portfolio.deleted', async () => {
    const items = [
      createItem({ id: 'item-1' }),
      createItem({ id: 'item-2', asset_id: 'asset-2' }),
    ];
    itemFindByPortfolio.mockResolvedValue(Result.success(items));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(eventDeleteByPayload).toHaveBeenCalledTimes(2);
    expect(eventDeleteByPayload).toHaveBeenCalledWith(context, 'item-1');
    expect(eventDeleteByPayload).toHaveBeenCalledWith(context, 'item-2');
    expect(publish).toHaveBeenCalledTimes(3);
    expect(publish.mock.calls[0]?.[1].toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.deleted',
      type: 'portfolio-item',
      payload_id: 'item-1',
      data: {
        id: 'item-1',
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-1',
        quantity: '0.5',
      },
      created_at: now,
    });
    expect(publish.mock.calls[1]?.[1].toRecord()).toEqual({
      id: undefined,
      event: 'portfolio-item.deleted',
      type: 'portfolio-item',
      payload_id: 'item-2',
      data: {
        id: 'item-2',
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-2',
        quantity: '0.5',
      },
      created_at: now,
    });
    expect(publish.mock.calls[2]?.[1]).toBeInstanceOf(PortfolioDeletedEvent);
    expect(result.isSuccess()).toBe(true);
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    portfolioFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('missing'),
    );

    expect(portfolioFindDescendantIds).not.toHaveBeenCalled();
    expect(portfolioDeleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio missing not found'),
    );
  });

  it('returns 409 and rolls back when the portfolio has children', async () => {
    portfolioFindDescendantIds.mockResolvedValue(Result.success(['child-1']));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(itemFindByPortfolio).not.toHaveBeenCalled();
    expect(portfolioDeleteById).not.toHaveBeenCalled();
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

    expect(portfolioLockTree).not.toHaveBeenCalled();
    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(portfolioDeleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the lock cannot be taken', async () => {
    const error = new Error('lock failed');
    portfolioLockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(portfolioDeleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the portfolio cannot be deleted', async () => {
    portfolioDeleteById.mockResolvedValue(
      Result.fail(new Error('delete failed')),
    );

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back the deletion when an item event cannot be cleared', async () => {
    itemFindByPortfolio.mockResolvedValue(
      Result.success([createItem({ id: 'item-1' })]),
    );
    eventDeleteByPayload.mockResolvedValue(
      Result.fail(new Error('delete failed')),
    );

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(portfolioDeleteById).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back the deletion when an item event cannot be written', async () => {
    itemFindByPortfolio.mockResolvedValue(
      Result.success([createItem({ id: 'item-1' })]),
    );
    publish.mockResolvedValue(Result.fail(new Error('event insert failed')));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(portfolioDeleteById).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back the deletion when the event cannot be written', async () => {
    publish.mockResolvedValue(Result.fail(new Error('event insert failed')));

    const result = await handler.handle(
      context,
      new DeletePortfolioCommand('portfolio-1'),
    );

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });
});

function portfolioFake(
  methods: Partial<IPortfolioRepository>,
): IPortfolioRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    list: jest.fn(),
    deleteById: jest.fn(),
    findDescendantIds: jest.fn(),
    lockTree: jest.fn(),
    listBound: jest.fn(),
    ...methods,
  };
}

function itemFake(
  methods: Partial<IPortfolioItemRepository>,
): IPortfolioItemRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIdForUpdate: jest.fn(),
    list: jest.fn(),
    findByPortfolio: jest.fn(),
    deleteById: jest.fn(),
    ...methods,
  };
}

function eventFake(methods: Partial<IEventRepository>): IEventRepository {
  return {
    save: jest.fn(),
    findByPayload: jest.fn(),
    findByEvent: jest.fn(),
    deleteByPayload: jest.fn(),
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

function createItem(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '0.5',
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
