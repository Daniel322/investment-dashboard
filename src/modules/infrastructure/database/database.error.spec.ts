import { DatabaseError, toDatabaseError } from './database.error';

describe('toDatabaseError', () => {
  it('keeps a DatabaseError as is', () => {
    const error = new DatabaseError('boom', { retriable: true });

    expect(toDatabaseError(error)).toBe(error);
  });

  it.each<[string, boolean]>([
    ['08006', true],
    ['40001', true],
    ['40P01', true],
    ['53300', true],
    ['55P03', true],
    ['57P01', true],
    ['58000', true],
    ['22P02', false],
    ['23505', false],
    ['42601', false],
  ])('maps SQLSTATE %s to retriable %p', (code, retriable) => {
    const failure = Object.assign(new Error('database failure'), { code });

    const error = toDatabaseError(failure);

    expect(error).toBeInstanceOf(DatabaseError);
    expect(error.message).toBe('database failure');
    expect(error.code).toBe(code);
    expect(error.retriable).toBe(retriable);
    expect(error.cause).toBe(failure);
  });

  it.each(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EAI_AGAIN'])(
    'maps the Node code %s to retriable',
    (code) => {
      const failure = Object.assign(new Error('connect failed'), { code });

      const error = toDatabaseError(failure);

      expect(error.code).toBe(code);
      expect(error.retriable).toBe(true);
    },
  );

  it('maps the pool checkout timeout to retriable', () => {
    const error = toDatabaseError(
      new Error('timeout exceeded when trying to connect'),
    );

    expect(error.code).toBeUndefined();
    expect(error.retriable).toBe(true);
  });

  it('does not retry a query against a pool that was already closed', () => {
    const error = toDatabaseError(
      new Error('Cannot use a pool after calling end on the pool'),
    );

    expect(error.retriable).toBe(false);
  });

  it('wraps a value that is not an error and does not retry it', () => {
    const error = toDatabaseError('boom');

    expect(error).toBeInstanceOf(DatabaseError);
    expect(error.message).toBe('boom');
    expect(error.retriable).toBe(false);
    expect(error.cause).toBe('boom');
  });
});
