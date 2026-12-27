import { isRetriable } from '@common/errors/app.error';
import { Result } from './result';

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_DELAY_MS = 0;

export type RetryOptions = {
  /** Общее число попыток, включая первую. По умолчанию 3. */
  attempts?: number;
  /** Пауза между попытками в миллисекундах. По умолчанию 0. */
  delayMs?: number;
};

/**
 * Повторяет операцию, пока она возвращает исключительный результат с повторяемой
 * ошибкой.
 *
 * Повторяемость определяет сама ошибка (см. AppError): ошибка без этого признака
 * не повторяется. Брошенное исключение — баг, а не сбой, который стоит переждать,
 * поэтому оно пробрасывается как есть. Возвращается первый успешный результат или
 * последний исключительный.
 */
export class Retry {
  private readonly attempts: number;
  private readonly delayMs: number;

  constructor(options: RetryOptions = {}) {
    const { attempts = DEFAULT_ATTEMPTS, delayMs = DEFAULT_DELAY_MS } = options;
    if (!Number.isInteger(attempts) || attempts < 1) {
      throw new TypeError(
        `Retry attempts must be an integer of at least 1, got ${attempts}`,
      );
    }
    if (!Number.isFinite(delayMs) || delayMs < 0) {
      throw new TypeError(
        `Retry delay must be a non-negative number of milliseconds, got ${delayMs}`,
      );
    }

    this.attempts = attempts;
    this.delayMs = delayMs;
  }

  public async run<T>(
    operation: () => Promise<Result<T, Error>>,
  ): Promise<Result<T, Error>> {
    let result = await operation();
    for (
      let attempt = 2;
      attempt <= this.attempts &&
      result.isExceptional() &&
      isRetriable(result.exception);
      attempt++
    ) {
      await pause(this.delayMs);
      result = await operation();
    }

    return result;
  }
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
