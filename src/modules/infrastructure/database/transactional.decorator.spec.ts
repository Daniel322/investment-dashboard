import type { PoolClient } from 'pg';
import { Context } from '@common/context/context';
import type { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from './database.interface';
import { Transactional } from './transactional.decorator';

describe('Transactional', () => {
  let startTransaction: jest.MockedFunction<
    IDatabaseConnection['startTransaction']
  >;
  let commitTransaction: jest.MockedFunction<
    IDatabaseConnection['commitTransaction']
  >;
  let rollbackTransaction: jest.MockedFunction<
    IDatabaseConnection['rollbackTransaction']
  >;
  let context: IContext;
  let host: Sample;

  beforeEach(() => {
    startTransaction = jest.fn().mockResolvedValue(Result.success());
    commitTransaction = jest.fn().mockResolvedValue(Result.success());
    rollbackTransaction = jest.fn().mockResolvedValue(Result.success());
    context = createContext();
    host = new Sample({
      query: jest.fn(),
      startTransaction,
      commitTransaction,
      rollbackTransaction,
    });
  });

  it('commits and returns the method result after a successful result', async () => {
    const result = await host.success(context, 21);

    expect(startTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).toHaveBeenCalledWith(context);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(callOrder(startTransaction)).toBeLessThan(
      callOrder(commitTransaction),
    );
    expect(result.value).toBe(42);
  });

  it('rolls back and returns the method error after an exceptional result', async () => {
    const error = new Error('save failed');

    const result = await host.failure(context, error);

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(callOrder(startTransaction)).toBeLessThan(
      callOrder(rollbackTransaction),
    );
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the method error when the rollback also fails', async () => {
    const error = new Error('save failed');
    rollbackTransaction.mockResolvedValue(
      Result.fail(new Error('rollback failed')),
    );

    const result = await host.failure(context, error);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('does not call the method when the transaction cannot start', async () => {
    const error = new Error('connect failed');
    startTransaction.mockResolvedValue(Result.fail(error));

    const result = await host.tracked(context);

    expect(host.visits).toBe(0);
    expect(rollbackTransaction).not.toHaveBeenCalled();
    expect(commitTransaction).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the error when the transaction cannot be committed', async () => {
    const error = new Error('commit failed');
    commitTransaction.mockResolvedValue(Result.fail(error));

    const result = await host.success(context, 21);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('rolls back and rethrows when the method rejects', async () => {
    const error = new TypeError('boom');

    await expect(host.bug(context, error)).rejects.toBe(error);

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
  });

  it('rolls back and rethrows when the method throws synchronously', async () => {
    const error = new TypeError('boom');

    await expect(host.syncBug(context, error)).rejects.toBe(error);

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
  });

  it('rolls back and throws when the method does not return Result', async () => {
    await expect(host.noResult(context)).rejects.toThrow(
      'Transactional: the method must return Result',
    );

    expect(rollbackTransaction).toHaveBeenCalledWith(context);
    expect(commitTransaction).not.toHaveBeenCalled();
  });

  it('throws before touching the database when the class has no database field', async () => {
    await expect(new NoDatabase().handle(context)).rejects.toThrow(
      'Transactional: the class has no database field',
    );

    expect(startTransaction).not.toHaveBeenCalled();
  });

  it('throws before touching the database when there is no context', async () => {
    await expect(
      host.success(undefined as unknown as IContext, 21),
    ).rejects.toThrow('Transactional: the first argument must be a context');

    expect(startTransaction).not.toHaveBeenCalled();
  });

  describe('inside an open transaction', () => {
    let open: IContext;

    beforeEach(() => {
      open = createContext({} as PoolClient);
    });

    it('runs the method in the outer transaction without touching it', async () => {
      const result = await host.success(open, 21);

      expect(result.value).toBe(42);
      expect(startTransaction).not.toHaveBeenCalled();
      expect(commitTransaction).not.toHaveBeenCalled();
      expect(rollbackTransaction).not.toHaveBeenCalled();
    });

    it('returns the method error to the caller without touching the transaction', async () => {
      const error = new Error('save failed');

      const result = await host.failure(open, error);

      expect(result.exception).toBe(error);
      expect(rollbackTransaction).not.toHaveBeenCalled();
      expect(commitTransaction).not.toHaveBeenCalled();
    });

    it('rethrows the method exception without touching the transaction', async () => {
      const error = new TypeError('boom');

      await expect(host.bug(open, error)).rejects.toBe(error);

      expect(rollbackTransaction).not.toHaveBeenCalled();
      expect(commitTransaction).not.toHaveBeenCalled();
    });

    it('throws without touching the transaction when the method does not return Result', async () => {
      await expect(host.noResult(open)).rejects.toThrow(
        'Transactional: the method must return Result',
      );

      expect(rollbackTransaction).not.toHaveBeenCalled();
      expect(commitTransaction).not.toHaveBeenCalled();
    });
  });

  describe('a decorated method called from another decorated method', () => {
    let start: jest.MockedFunction<IDatabaseConnection['startTransaction']>;
    let commit: jest.MockedFunction<IDatabaseConnection['commitTransaction']>;
    let rollback: jest.MockedFunction<
      IDatabaseConnection['rollbackTransaction']
    >;
    let real: Context;
    let nested: Nested;

    beforeEach(() => {
      real = new Context('request-1');
      const occupying = createOccupyingDatabase(real);
      start = occupying.startTransaction;
      commit = occupying.commitTransaction;
      rollback = occupying.rollbackTransaction;
      nested = new Nested({
        query: jest.fn(),
        startTransaction: start,
        commitTransaction: commit,
        rollbackTransaction: rollback,
      });
    });

    it('runs both bodies in one transaction', async () => {
      const result = await nested.outer(real);

      expect(nested.order).toEqual(['outer:start', 'inner', 'outer:finish']);
      expect(start).toHaveBeenCalledTimes(1);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(rollback).not.toHaveBeenCalled();
      expect(result.value).toBe('outer done');
      expect(real.getClient()).toBeUndefined();
    });

    it('rolls the outer transaction back once when the inner method fails', async () => {
      const error = new Error('inner failed');

      const result = await nested.outer(real, error);

      expect(nested.order).toEqual(['outer:start', 'inner', 'outer:finish']);
      expect(start).toHaveBeenCalledTimes(1);
      expect(rollback).toHaveBeenCalledTimes(1);
      expect(commit).not.toHaveBeenCalled();
      expect(result.exception).toBe(error);
      expect(real.getClient()).toBeUndefined();
    });
  });
});

class Sample {
  public visits = 0;

  public readonly factor = 2;

  public constructor(public readonly database: IDatabaseConnection) {}

  @Transactional()
  public success(
    context: IContext,
    value: number,
  ): Promise<Result<number, Error>> {
    return Promise.resolve(Result.success(value * this.factor));
  }

  @Transactional()
  public failure(
    context: IContext,
    error: Error,
  ): Promise<Result<never, Error>> {
    return Promise.resolve(Result.fail(error));
  }

  @Transactional()
  public tracked(context: IContext): Promise<Result<string, Error>> {
    this.visits += 1;
    return Promise.resolve(Result.success(context.requestId));
  }

  @Transactional()
  public async bug(
    context: IContext,
    error: Error,
  ): Promise<Result<never, Error>> {
    await Promise.resolve();
    throw error;
  }

  @Transactional()
  public syncBug(
    context: IContext,
    error: Error,
  ): Promise<Result<never, Error>> {
    throw error;
  }

  @Transactional()
  public noResult(context: IContext): Promise<string> {
    return Promise.resolve(context.requestId);
  }
}

class NoDatabase {
  @Transactional()
  public handle(context: IContext): Promise<Result<string, Error>> {
    return Promise.resolve(Result.success(context.requestId));
  }
}

class Nested {
  public readonly order: string[] = [];

  public constructor(public readonly database: IDatabaseConnection) {}

  @Transactional()
  public async outer(
    context: IContext,
    innerError?: Error,
  ): Promise<Result<string, Error>> {
    this.order.push('outer:start');
    const inner = await this.inner(context, innerError);
    this.order.push('outer:finish');
    if (inner.isExceptional()) {
      return Result.fail(inner.exception);
    }

    return Result.success('outer done');
  }

  @Transactional()
  public inner(
    context: IContext,
    error?: Error,
  ): Promise<Result<string, Error>> {
    this.order.push('inner');
    return Promise.resolve(
      error === undefined ? Result.success('inner done') : Result.fail(error),
    );
  }
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

/**
 * База ведёт себя как настоящая: занимает клиент контекста при старте транзакции
 * и освобождает его при завершении.
 */
function createOccupyingDatabase(context: Context): {
  startTransaction: jest.MockedFunction<
    IDatabaseConnection['startTransaction']
  >;
  commitTransaction: jest.MockedFunction<
    IDatabaseConnection['commitTransaction']
  >;
  rollbackTransaction: jest.MockedFunction<
    IDatabaseConnection['rollbackTransaction']
  >;
} {
  const startTransaction: IDatabaseConnection['startTransaction'] = () =>
    Promise.resolve(context.setClient({} as PoolClient));
  const commitTransaction: IDatabaseConnection['commitTransaction'] = () =>
    Promise.resolve(context.clearClient());
  const rollbackTransaction: IDatabaseConnection['rollbackTransaction'] = () =>
    Promise.resolve(context.clearClient());

  return {
    startTransaction: jest.fn(startTransaction),
    commitTransaction: jest.fn(commitTransaction),
    rollbackTransaction: jest.fn(rollbackTransaction),
  };
}

function createContext(client?: PoolClient): IContext {
  return {
    requestId: 'request-1',
    getClient: () => client,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}
