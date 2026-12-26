import {
  ConflictException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConflictError } from './conflict.error';
import { NotFoundError } from './not-found.error';
import { toHttpException } from './to-http-exception';

describe('toHttpException', () => {
  it('maps NotFoundError to 404', () => {
    const exception = toHttpException(new NotFoundError('Portfolio missing'));

    expect(exception).toBeInstanceOf(NotFoundException);
    expect(exception).toBeInstanceOf(HttpException);
    expect(exception.getStatus()).toBe(404);
    expect(exception.message).toBe('Portfolio missing');
  });

  it('maps ConflictError to 409', () => {
    const exception = toHttpException(
      new ConflictError('Portfolio has children'),
    );

    expect(exception).toBeInstanceOf(ConflictException);
    expect(exception.getStatus()).toBe(409);
    expect(exception.message).toBe('Portfolio has children');
  });

  it.each([
    ['a plain Error', new Error('save failed')],
    ['an AppError', new (class extends Error {})('boom')],
  ])('maps %s to 500 with the error text', (_case, error) => {
    const exception = toHttpException(error as Error);

    expect(exception).toBeInstanceOf(InternalServerErrorException);
    expect(exception.getStatus()).toBe(500);
    expect(exception.message).toBe((error as Error).message);
  });
});
