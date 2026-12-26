import { AppError } from './app.error';
import { NotFoundError } from './not-found.error';

describe('NotFoundError', () => {
  it('is an AppError', () => {
    expect(new NotFoundError('Portfolio missing')).toBeInstanceOf(AppError);
    expect(new NotFoundError('Portfolio missing')).toBeInstanceOf(Error);
  });

  it('is not retriable and carries the message', () => {
    const error = new NotFoundError('Portfolio missing');

    expect(error.message).toBe('Portfolio missing');
    expect(error.name).toBe('NotFoundError');
    expect(error.retriable).toBe(false);
  });
});
