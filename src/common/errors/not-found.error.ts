import { AppError } from './app.error';

/** Объект, который искали, не найден: ответ API — 404. */
export class NotFoundError extends AppError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, false, options);
    this.name = 'NotFoundError';
  }
}
