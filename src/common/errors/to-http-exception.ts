import {
  ConflictException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConflictError } from './conflict.error';
import { NotFoundError } from './not-found.error';

/**
 * Переводит исключительный результат обработчика в HTTP-ответ: «не найдено» —
 * 404, конфликт состояния — 409, остальное — 500 с текстом ошибки.
 */
export function toHttpException(error: Error): HttpException {
  if (error instanceof NotFoundError) {
    return new NotFoundException(error.message);
  }

  if (error instanceof ConflictError) {
    return new ConflictException(error.message);
  }

  return new InternalServerErrorException(error.message);
}
