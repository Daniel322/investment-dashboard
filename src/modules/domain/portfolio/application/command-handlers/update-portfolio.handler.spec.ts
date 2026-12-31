import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { UpdatePortfolioCommand } from '@domain/portfolio/application/commands/update-portfolio.cmd';
import { UpdatePortfolioCommandHandler } from './update-portfolio.handler';

describe('UpdatePortfolioCommandHandler', () => {
  const context = createContext();
  const now = new Date('2024-06-01T00:00:00.000Z');

  let findById: jest.MockedFunction<IPortfolioRepository['findById']>;
  let findDescendantIds: jest.MockedFunction<
    IPortfolioRepository['findDescendantIds']
  >;
  let save: jest.MockedFunction<IPortfolioRepository['save']>;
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
  let handler: UpdatePortfolioCommandHandler;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    findById = jest.fn().mockResolvedValue(Result.success(createRecord()));
    findDescendantIds = jest.fn().mockResolvedValue(Result.success([]));
    save = jest.fn().mockResolvedValue(Result.success(createRecord()));
    lockTree = jest.fn().mockResolvedValue(Result.success());
    publish = jest.fn().mockResolvedValue(Result.success({ id: 1 }));
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());

    handler = new UpdatePortfolioCommandHandler(
      repositoryFake({ findById, findDescendantIds, save, lockTree }),
      databaseFake({
        startTransaction,
        commitTransaction,
        rollbackTransaction,
      }),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('renames the portfolio and writes no event', async () => {
    const stored = createRecord({ name: 'Broker 2' });
    save.mockResolvedValue(Result.success(stored));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', 'Broker 2', undefined),
    );

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(save).toHaveBeenCalledWith(context, {
      id: 'portfolio-1',
      name: 'Broker 2',
      parent_id: null,
      position_source: null,
      account_id: null,
      auto_add: true,
      auto_delete: false,
      created_at: new Date('2024-01-01T00:00:00.000Z'),
      updated_at: now,
    });
    expect(publish).not.toHaveBeenCalled();
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(lockTree)).toBeLessThan(callOrder(findById));
    expect(callOrder(findById)).toBeLessThan(callOrder(save));
    expect(callOrder(save)).toBeLessThan(callOrder(commitTransaction));
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('moves the portfolio under another parent', async () => {
    findById.mockImplementation((_context, id) =>
      Promise.resolve(
        Result.success(
          id === 'parent-2'
            ? createRecord({ id: 'parent-2', name: 'Exchange' })
            : createRecord(),
        ),
      ),
    );

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, 'parent-2'),
    );

    expect(findById).toHaveBeenCalledWith(context, 'parent-2');
    expect(findDescendantIds).toHaveBeenCalledWith(context, 'portfolio-1');
    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ name: 'Broker', parent_id: 'parent-2' }),
    );
    expect(publish).not.toHaveBeenCalled();
    expect(result.isSuccess()).toBe(true);
  });

  it('renames and moves in one command', async () => {
    findById.mockImplementation((_context, id) =>
      Promise.resolve(
        Result.success(
          id === 'parent-2'
            ? createRecord({ id: 'parent-2', name: 'Exchange' })
            : createRecord(),
        ),
      ),
    );

    await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', 'Broker 2', 'parent-2'),
    );

    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ name: 'Broker 2', parent_id: 'parent-2' }),
    );
  });

  it('moves to the root when parentId is null', async () => {
    findById.mockResolvedValue(
      Result.success(createRecord({ parent_id: 'parent-1' })),
    );

    await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, null),
    );

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findDescendantIds).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ parent_id: null }),
    );
  });

  it('returns the record without touching the database when nothing changes', async () => {
    const stored = createRecord({ parent_id: 'parent-1' });
    findById.mockResolvedValue(Result.success(stored));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', 'Broker', 'parent-1'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(findDescendantIds).not.toHaveBeenCalled();
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual(stored);
  });

  it('returns 404 and rolls back when the portfolio does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('missing', 'Broker 2', undefined),
    );

    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Portfolio missing not found'),
    );
  });

  it('returns 404 and rolls back when the new parent does not exist', async () => {
    findById
      .mockResolvedValueOnce(Result.success(createRecord()))
      .mockResolvedValueOnce(Result.success(undefined));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, 'parent-2'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(findDescendantIds).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new NotFoundError('Parent portfolio parent-2 not found'),
    );
  });

  it('returns 409 and rolls back when the portfolio is moved under itself', async () => {
    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, 'portfolio-1'),
    );

    expect(findDescendantIds).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new ConflictError('Cannot move a portfolio under itself'),
    );
  });

  it('returns 409 and rolls back when the portfolio is moved under its descendant', async () => {
    findDescendantIds.mockResolvedValue(
      Result.success(['child-1', 'grandchild-1']),
    );

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, 'grandchild-1'),
    );

    expect(save).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new ConflictError('Cannot move a portfolio under its descendant'),
    );
  });

  describe('binding and flags', () => {
    it('binds a tintvest account and saves the flags', async () => {
      const command = new UpdatePortfolioCommand(
        'portfolio-1',
        undefined,
        undefined,
        'tinvest',
        'account-1',
        false,
        true,
      );

      const result = await handler.handle(context, command);

      expect(lockTree).toHaveBeenCalledWith(context);
      expect(save).toHaveBeenCalledWith(
        context,
        expect.objectContaining({
          position_source: 'tinvest',
          account_id: 'account-1',
          auto_add: false,
          auto_delete: true,
        }),
      );
      expect(result.isSuccess()).toBe(true);
    });

    it('binds bybit without an account id', async () => {
      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          'bybit',
          undefined,
        ),
      );

      expect(save).toHaveBeenCalledWith(
        context,
        expect.objectContaining({
          position_source: 'bybit',
          account_id: null,
        }),
      );
      expect(result.isSuccess()).toBe(true);
    });

    it('unbinds with a null source and clears the account', async () => {
      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          null,
          'account-1',
        ),
      );

      expect(save).toHaveBeenCalledWith(
        context,
        expect.objectContaining({
          position_source: null,
          account_id: null,
        }),
      );
      expect(result.isSuccess()).toBe(true);
    });

    it('rejects bybit binding with an account id', async () => {
      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          'bybit',
          'account-1',
        ),
      );

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Account id must be empty for the bybit position source',
      );
    });

    it('updates flags alone without touching the binding', async () => {
      save.mockClear();

      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          undefined,
          undefined,
          false,
        ),
      );

      expect(save).toHaveBeenCalledWith(
        context,
        expect.objectContaining({
          position_source: null,
          auto_add: false,
        }),
      );
      expect(result.isSuccess()).toBe(true);
    });

    it('fails when tintvest is bound without an account', async () => {
      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          'tinvest',
          null,
        ),
      );

      expect(lockTree).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Account id is required for the tintvest position source',
      );
    });

    it('fails when an account id is passed without a source', async () => {
      const result = await handler.handle(
        context,
        new UpdatePortfolioCommand(
          'portfolio-1',
          undefined,
          undefined,
          undefined,
          'account-1',
        ),
      );

      expect(lockTree).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'Account id requires a position source',
      );
    });
  });

  it('refuses an empty name before the transaction', async () => {
    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', '   ', undefined),
    );

    expect(startTransaction).not.toHaveBeenCalled();
    expect(lockTree).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Portfolio name cannot be empty'),
    );
  });

  it('refuses a command without fields before the transaction', async () => {
    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', undefined, undefined),
    );

    expect(startTransaction).not.toHaveBeenCalled();
    expect(findById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Nothing to update: pass a name or a parent'),
    );
  });

  it('rolls back when the lock cannot be taken', async () => {
    const error = new Error('lock failed');
    lockTree.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', 'Broker 2', undefined),
    );

    expect(findById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back when the portfolio cannot be saved', async () => {
    const error = new Error('save failed');
    save.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new UpdatePortfolioCommand('portfolio-1', 'Broker 2', undefined),
    );

    expect(publish).not.toHaveBeenCalled();
    expect(rollbackTransaction).toHaveBeenCalledWith(context);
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
