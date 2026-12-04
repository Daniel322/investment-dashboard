/**
 * Базовая ошибка проекта.
 *
 * retriable=true у сбоев, которые обычно проходят сами: перегрузка, обрыв
 * соединения, перезапуск. По этому признаку Retry решает, повторять ли операцию.
 * Умолчание false: неизвестное не повторяем.
 */
export class AppError extends Error {
  public readonly retriable: boolean;

  constructor(
    message: string,
    retriable: boolean = false,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'AppError';
    this.retriable = retriable;
  }
}

/** Повторяема ли ошибка: только AppError с retriable=true. */
export function isRetriable(error: unknown): boolean {
  return error instanceof AppError && error.retriable;
}
