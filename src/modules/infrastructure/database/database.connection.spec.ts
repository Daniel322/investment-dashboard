import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, types } from 'pg';
import { Context } from '@common/context/context';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { DatabaseConnection } from './database.connection';
import { DatabaseError } from './database.error';

jest.mock('pg', () => ({
  Pool: jest.fn(),
  types: { setTypeParser: jest.fn() },
}));

jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

describe('DatabaseConnection', () => {
  let pool: { connect: jest.Mock; query: jest.Mock; on: jest.Mock };
  let client: { query: jest.Mock; release: jest.Mock };
  let connection: DatabaseConnection;

  beforeEach(() => {
    pool = { connect: jest.fn(), query: jest.fn(), on: jest.fn() };
    client = { query: jest.fn(), release: jest.fn() };
    (Pool as unknown as jest.Mock).mockImplementation(() => pool);
    connection = new DatabaseConnection(createConfig());
  });

  describe('int8 parsing', () => {
    it('configures int8 (OID 20) to parse into a number', () => {
      const setTypeParser = types.setTypeParser as unknown as jest.Mock;
      const calls = setTypeParser.mock.calls as unknown as Array<
        [number, (value: string) => number]
      >;

      expect(setTypeParser).toHaveBeenCalledWith(20, expect.any(Function));

      const parser = calls.find(([oid]) => oid === 20)?.[1];
      expect(parser?.('9754321000000')).toBe(9754321000000);
    });
  });

  describe('query', () => {
    it('wraps a failed query into a DatabaseError', async () => {
      const cause = Object.assign(new Error('connection terminated'), {
        code: 'ECONNRESET',
      });
      pool.query.mockRejectedValue(cause);

      const result = await connection.query(
        new Context('request-1'),
        'SELECT 1',
      );

      const exception = databaseFailure(result);
      expect(exception.message).toBe('connection terminated');
      expect(exception.code).toBe('ECONNRESET');
      expect(exception.retriable).toBe(true);
      expect(exception.cause).toBe(cause);
    });
  });

  describe('startTransaction', () => {
    it('wraps a failure to get a client from the pool', async () => {
      pool.connect.mockRejectedValue(
        new Error('timeout exceeded when trying to connect'),
      );
      const context = new Context('request-1');

      const result = await connection.startTransaction(context);

      expect(databaseFailure(result).retriable).toBe(true);
      expect(context.getClient()).toBeUndefined();
    });

    it('wraps a failed BEGIN, releases the client and keeps the context clean', async () => {
      pool.connect.mockResolvedValue(client);
      client.query.mockRejectedValueOnce(new Error('backend closed'));
      const context = new Context('request-1');

      const result = await connection.startTransaction(context);

      const exception = databaseFailure(result);
      expect(exception.message).toBe('backend closed');
      expect(exception.retriable).toBe(false);
      expect(client.release).toHaveBeenCalledWith(exception);
      expect(context.getClient()).toBeUndefined();
    });

    it('returns an error when a transaction is already started', async () => {
      const context = new Context('request-1');
      context.setClient(client as unknown as PoolClient);

      const result = await connection.startTransaction(context);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toEqual(
        new AppError('Transaction already started (request-1)'),
      );
      expect(pool.connect).not.toHaveBeenCalled();
    });
  });

  describe('commitTransaction', () => {
    it('wraps a failed COMMIT, releases the client and clears the context', async () => {
      pool.connect.mockResolvedValue(client);
      client.query.mockResolvedValueOnce({ rows: [] });
      client.query.mockRejectedValueOnce(
        Object.assign(new Error('serialization failure'), { code: '40001' }),
      );
      const context = new Context('request-1');
      const started = await connection.startTransaction(context);
      expect(started.isSuccess()).toBe(true);

      const result = await connection.commitTransaction(context);

      const exception = databaseFailure(result);
      expect(exception.code).toBe('40001');
      expect(exception.retriable).toBe(true);
      expect(client.release).toHaveBeenCalledWith(exception);
      expect(context.getClient()).toBeUndefined();
    });

    it('returns an error when there is no active transaction', async () => {
      const result = await connection.commitTransaction(
        new Context('request-1'),
      );

      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toEqual(
        new AppError('No active transaction (request-1)'),
      );
    });
  });
});

function databaseFailure<T>(result: Result<T, Error>): DatabaseError {
  if (!result.isExceptional() || !(result.exception instanceof DatabaseError)) {
    throw new Error('Expected an exceptional result with DatabaseError');
  }

  return result.exception;
}

function createConfig(): ConfigService {
  return {
    getOrThrow: () => 'postgres://localhost/dashboard',
  } as unknown as ConfigService;
}
