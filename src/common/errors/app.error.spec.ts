import { AppError, isRetriable } from './app.error';

describe('AppError', () => {
  it('is an Error', () => {
    expect(new AppError('boom')).toBeInstanceOf(Error);
  });

  it('is not retriable by default', () => {
    const error = new AppError('boom');

    expect(error.message).toBe('boom');
    expect(error.name).toBe('AppError');
    expect(error.retriable).toBe(false);
  });

  it('can be marked retriable', () => {
    expect(new AppError('boom', true).retriable).toBe(true);
  });

  it('keeps the cause', () => {
    const cause = new Error('root');

    expect(new AppError('boom', false, { cause }).cause).toBe(cause);
  });
});

describe('isRetriable', () => {
  it.each([undefined, null, 'error', new Error('plain'), new TypeError('bug')])(
    'is false for %p',
    (error) => {
      expect(isRetriable(error)).toBe(false);
    },
  );

  it('is false for an AppError that is not marked', () => {
    expect(isRetriable(new AppError('permanent'))).toBe(false);
  });

  it('is true for an AppError marked as retriable', () => {
    expect(isRetriable(new AppError('transient', true))).toBe(true);
  });
});
