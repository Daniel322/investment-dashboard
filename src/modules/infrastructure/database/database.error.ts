import { AppError } from '@common/errors/app.error';

/** Классы SQLSTATE: обрыв соединения, нехватка ресурсов, системная ошибка сервера. */
const RETRIABLE_SQLSTATE_PREFIXES = ['08', '53', '58'];

/** Отдельные SQLSTATE: сериализация, дедлок, ожидание блокировки, перезапуск сервера. */
const RETRIABLE_SQLSTATES = new Set([
  '40001',
  '40P01',
  '55P03',
  '57P01',
  '57P02',
  '57P03',
]);

/** Коды Node для сбоев соединения. */
const RETRIABLE_NODE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
]);

/** pg-pool бросает таймаут выдачи клиента обычным Error без кода — отличить можно только по тексту. */
const POOL_TIMEOUT_MESSAGE = 'timeout exceeded when trying to connect';

/** SQLSTATE — ровно пять знаков из цифр и заглавных латинских букв. */
const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;

/**
 * Ошибка работы с базой данных.
 *
 * code — SQLSTATE из ответа PostgreSQL (например, '40001') или код Node для сбоя
 * соединения (например, 'ECONNRESET'). Поля нет, если кода не было. Исходная
 * ошибка лежит в cause.
 */
export class DatabaseError extends AppError {
  public readonly code?: string;

  constructor(
    message: string,
    details: {
      code?: string;
      retriable: boolean;
      cause?: unknown;
    },
  ) {
    super(
      message,
      details.retriable,
      details.cause === undefined ? undefined : { cause: details.cause },
    );
    this.name = 'DatabaseError';
    this.code = details.code;
  }
}

/** Приводит любую ошибку, брошенную pg или Node, к DatabaseError. */
export function toDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) {
    return error;
  }

  const code = errorCode(error);
  return new DatabaseError(
    error instanceof Error ? error.message : String(error),
    {
      code,
      retriable: isRetriableFailure(error, code),
      cause: error,
    },
  );
}

/** SQLSTATE нарушения уникальности: повтор ключа. */
const UNIQUE_VIOLATION_SQLSTATE = '23505';

/**
 * Нарушено ограничение уникальности: пара «портфель, ассет» уже существует.
 * База сообщает об этом ошибкой, а не пустым результатом, поэтому распознаём
 * её и превращаем в ConflictError на границе хранилища.
 */
export function isUniqueViolation(error: unknown): boolean {
  return errorCode(error) === UNIQUE_VIOLATION_SQLSTATE;
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const { code } = error as { code?: unknown };
  return typeof code === 'string' || typeof code === 'number'
    ? String(code)
    : undefined;
}

function isRetriableFailure(error: unknown, code: string | undefined): boolean {
  if (code === undefined) {
    return error instanceof Error && error.message === POOL_TIMEOUT_MESSAGE;
  }
  if (RETRIABLE_NODE_CODES.has(code)) {
    return true;
  }

  return (
    SQLSTATE_PATTERN.test(code) &&
    (RETRIABLE_SQLSTATES.has(code) ||
      RETRIABLE_SQLSTATE_PREFIXES.some((prefix) => code.startsWith(prefix)))
  );
}
