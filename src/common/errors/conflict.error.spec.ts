import { AppError } from './app.error';
import { ConflictError } from './conflict.error';

describe('ConflictError', () => {
  it('is an AppError', () => {
    expect(new ConflictError('Portfolio has children')).toBeInstanceOf(
      AppError,
    );
    expect(new ConflictError('Portfolio has children')).toBeInstanceOf(Error);
  });

  it('is not retriable and carries the message', () => {
    const error = new ConflictError('Portfolio has children');

    expect(error.message).toBe('Portfolio has children');
    expect(error.name).toBe('ConflictError');
    expect(error.retriable).toBe(false);
  });
});
