import { randomUUID } from 'node:crypto';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { CreatePortfolioCommand } from '@domain/portfolio/application/commands/create-portfolio.cmd';
import { PortfolioCreatedEvent } from '@domain/portfolio/application/events/portfolio-created.event';
import { CreatePortfolioCommandHandler } from './create-portfolio.handler';

jest.mock('node:crypto', () => ({
  randomUUID: jest.fn(),
}));

describe('CreatePortfolioCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');
  const portfolioId = 'portfolio-1';

  let save: jest.MockedFunction<IPortfolioRepository['save']>;
  let findById: jest.MockedFunction<IPortfolioRepository['findById']>;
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
  let handler: CreatePortfolioCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    (randomUUID as jest.Mock).mockReturnValue(portfolioId);

    save = jest.fn().mockResolvedValue(Result.success(createRecord()));
    findById = jest.fn().mockResolvedValue(Result.success(undefined));
    lockTree = jest.fn().mockResolvedValue(Result.success());
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new CreatePortfolioCommandHandler(
      repositoryFake({ save, findById, lockTree }),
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

  it('creates a root portfolio and writes portfolio.created in one transaction', async () => {
    const command = new CreatePortfolioCommand('Broker', undefined);
    const stored = createRecord();

    const result = await handler.handle(context, command);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(findById).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(context, {
      id: portfolioId,
      name: 'Broker',
      parent_id: null,
      position_source: null,
      account_id: null,
      auto_add: true,
      auto_delete: false,
      created_at: now,
      updated_at: now,
    });
    expect(publishedEvent(publish).toRecord()).toEqual({
      id: undefined,
      event: 'portfolio.created',
      type: 'portfolio',
      payload_id: stored.id,
      data: stored,
      created_at: now,
    });
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(lockTree)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(publish));
    expect(callOrder(publish)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('creates a child portfolio and looks the parent up inside the transaction', async () => {
    findById.mockResolvedValue(
      Result.success(createRecord({ id: 'parent-1' })),
    );

    const result = await handler.handle(
      context,
      new CreatePortfolioCommand('Account', 'parent-1'),
    );

    expect(findById).toHaveBeenCalledWith(context, 'parent-1');
    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ parent_id: 'parent-1' }),
    );
    expect(callOrder(lockTree)).toBeLessThan(callOrder(findById));
    expect(callOrder(findById)).toBeLessThan(callOrder(save));
    expect(result.isSuccess()).toBe(true);
  });

  it('returns 404 and rolls back when the parent does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new CreatePortfolioCommand('Account', 'parent-1'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Parent portfolio parent-1 not found'),
    );
  });

  it('refuses an empty name before the transaction', async () => {
    const result = await handler.handle(
      context,
      new CreatePortfolioCommand('   ', undefined),
    );

    expect(startTransaction).not.toHaveBeenCalled();
    expect(lockTree).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Portfolio name cannot be empty'),
    );
  });

  it('returns the error and touches nothing when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(lockTree).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the lock cannot be taken', async () => {
    const error = new Error('lock failed');
    lockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(findById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and writes no event when the portfolio cannot be saved', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, createCommand());

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back the portfolio when the event cannot be written', async () => {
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
    listBound: jest.fn(),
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

function createCommand(): CreatePortfolioCommand {
  return new CreatePortfolioCommand('Broker', undefined);
}

function publishedEvent(
  publish: jest.MockedFunction<IEventPublisher['publish']>,
): PortfolioCreatedEvent {
  const event = publish.mock.calls[0]?.[1];
  if (!(event instanceof PortfolioCreatedEvent)) {
    throw new Error('Expected PortfolioCreatedEvent to be published');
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
    position_source: null,
    account_id: null,
    auto_add: true,
    auto_delete: false,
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
