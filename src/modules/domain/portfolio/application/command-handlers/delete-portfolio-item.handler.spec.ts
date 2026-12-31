import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemDeletedEvent } from '@domain/portfolio/application/events/portfolio-item.deleted.event';
import { DeletePortfolioItemCommand } from '@domain/portfolio/application/commands/delete-portfolio-item.cmd';
import { DeletePortfolioItemCommandHandler } from './delete-portfolio-item.handler';

describe('DeletePortfolioItemCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');

  let portfolioFindById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let itemFindByIdForUpdate: jest.MockedFunction<
    IPortfolioItemRepository['findByIdForUpdate']
  >;
  let itemLockTree: jest.MockedFunction<IPortfolioRepository['lockTree']>;
  let deleteById: jest.MockedFunction<IPortfolioItemRepository['deleteById']>;
  let deleteByPayload: jest.MockedFunction<IEventRepository['deleteByPayload']>;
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
  let handler: DeletePortfolioItemCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    portfolioFindById = jest
      .fn()
      .mockResolvedValue(Result.success(createPortfolio()));
    itemFindByIdForUpdate = jest
      .fn()
      .mockResolvedValue(Result.success(createItem()));
    itemLockTree = jest.fn().mockResolvedValue(Result.success());
    deleteById = jest.fn().mockResolvedValue(Result.success(createItem()));
    deleteByPayload = jest.fn().mockResolvedValue(Result.success(2));
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new DeletePortfolioItemCommandHandler(
      portfolioFake({ findById: portfolioFindById, lockTree: itemLockTree }),
      itemFake({ findByIdForUpdate: itemFindByIdForUpdate, deleteById }),
      eventFake({ deleteByPayload }),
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

  it('deletes the row, clears the old events, then writes portfolio-item.deleted', async () => {
    const command = new DeletePortfolioItemCommand('portfolio-1', 'item-1');

    const result = await handler.handle(context, command);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(portfolioFindById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(itemFindByIdForUpdate).toHaveBeenCalledWith(context, 'item-1');
    expect(deleteById).toHaveBeenCalledWith(context, 'item-1');
    expect(deleteByPayload).toHaveBeenCalledWith(context, 'item-1');
    expect(publishedEvent(publish).toRecord()).toEqual({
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
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(itemLockTree)).toBeLessThan(callOrder(portfolioFindById));
    expect(callOrder(portfolioFindById)).toBeLessThan(
      callOrder(itemFindByIdForUpdate),
    );
    expect(callOrder(itemFindByIdForUpdate)).toBeLessThan(
      callOrder(deleteById),
    );
    expect(callOrder(deleteById)).toBeLessThan(callOrder(deleteByPayload));
    expect(callOrder(deleteByPayload)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(createItem());
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    portfolioFindById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(itemFindByIdForUpdate).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio portfolio-1 not found'),
    );
  });

  it('returns 404 and rolls back when the item does not exist', async () => {
    itemFindByIdForUpdate.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, createCommand());

    expect(deleteById).not.toHaveBeenCalled();
    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('returns 404 and rolls back when the item belongs to another portfolio', async () => {
    itemFindByIdForUpdate.mockResolvedValue(
      Result.success(createItem({ portfolio_id: 'portfolio-2' })),
    );

    const result = await handler.handle(context, createCommand());

    expect(deleteById).not.toHaveBeenCalled();
    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio item item-1 not found'),
    );
  });

  it('rolls back when the tree lock cannot be taken', async () => {
    const error = new Error('lock failed');
    itemLockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(itemFindByIdForUpdate).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the row cannot be deleted', async () => {
    deleteById.mockResolvedValue(Result.fail(new Error('delete failed')));

    const result = await handler.handle(context, createCommand());

    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back when the old events cannot be cleared', async () => {
    deleteByPayload.mockResolvedValue(Result.fail(new Error('delete failed')));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('rolls back when the event cannot be written', async () => {
    publish.mockResolvedValue(Result.fail(new Error('event insert failed')));

    const result = await handler.handle(context, createCommand());

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
  });

  it('returns the error when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(portfolioFindById).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(deleteByPayload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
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

function createCommand(): DeletePortfolioItemCommand {
  return new DeletePortfolioItemCommand('portfolio-1', 'item-1');
}

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): PortfolioItemDeletedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof PortfolioItemDeletedEvent)) {
    throw new Error('Expected PortfolioItemDeletedEvent to be published');
  }

  return event;
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

function createPortfolio(): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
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
