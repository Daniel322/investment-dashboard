import { AppError } from './app.error';

/** Действие противоречит текущему состоянию данных: ответ API — 409. */
export class ConflictError extends AppError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, false, options);
    this.name = 'ConflictError';
  }
}
