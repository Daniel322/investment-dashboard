import { AppError } from '@common/errors/app.error';

/** Код статуса T-Invest API у ответа «инструмент не найден». */
export const T_INVEST_NOT_FOUND = 5;

/**
 * Коды статуса T-Invest API, при которых сбой обычно проходит сам: истёк срок
 * ожидания, лимит запросов, внутренняя ошибка или недоступность сервиса.
 */
const RETRIABLE_CODES = new Set([4, 8, 10, 13, 14]);

/**
 * Ошибка запроса к T-Invest API.
 *
 * code — код статуса из тела ответа. Поля нет, если ответа не было или кода в
 * нём не оказалось. Исходная ошибка лежит в cause.
 *
 * retriable=true у сбоев, которые обычно проходят сами: лимит запросов,
 * недоступность сервиса, обрыв соединения, таймаут.
 */
export class TInvestmentsError extends AppError {
  public readonly code?: number;

  constructor(
    message: string,
    details: {
      code?: number;
      retriable: boolean;
      cause?: unknown;
    },
  ) {
    super(
      message,
      details.retriable,
      details.cause === undefined ? undefined : { cause: details.cause },
    );
    this.name = 'TInvestmentsError';
    this.code = details.code;
  }
}

/**
 * Приводит любое брошенное значение к TInvestmentsError.
 *
 * REST-клиент бросает Error с текстом тела ответа на не-2xx. Если в теле есть
 * код статуса, повторяемость определяется по нему. Ошибка без такого тела —
 * сбой транспорта: запрос отправлен, но ответа не было.
 */
export function toTInvestmentsError(
  subject: string,
  error: unknown,
): TInvestmentsError {
  if (error instanceof TInvestmentsError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);
  const body = error instanceof Error ? parseBody(error.message) : undefined;
  if (body !== undefined) {
    return new TInvestmentsError(
      `Failed to ${subject}: ${body.message ?? message}`,
      {
        code: body.code,
        retriable: body.code !== undefined && RETRIABLE_CODES.has(body.code),
        cause: error,
      },
    );
  }

  // Запрос отправлен, но ответа не было: таймаут, обрыв соединения.
  if (error instanceof Error) {
    return new TInvestmentsError(`Failed to ${subject}: ${message}`, {
      retriable: true,
      cause: error,
    });
  }

  // Остальное — ошибки подготовки запроса.
  return new TInvestmentsError(`Failed to ${subject}: ${message}`, {
    retriable: false,
    cause: error,
  });
}

/** Выбирает из тела ответа код статуса и сообщение; не JSON — undefined. */
function parseBody(
  text: string,
): { code?: number; message?: string } | undefined {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null) {
      return undefined;
    }

    const { code, message } = value as { code?: unknown; message?: unknown };
    return {
      code:
        typeof code === 'number' && Number.isInteger(code) ? code : undefined,
      message: typeof message === 'string' ? message : undefined,
    };
  } catch {
    return undefined;
  }
}
