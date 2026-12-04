import { AppError } from '@common/errors/app.error';

/**
 * Ошибка запроса к Bybit.
 *
 * status — HTTP-статус ответа, code — код Bybit (retCode) из тела ответа.
 * Поля нет, если ответа не было или кода в нём не оказалось.
 *
 * retriable=true у сбоев, которые обычно проходят сами: перегрузка сервера,
 * rate limit, обрыв соединения. Только такие запросы имеет смысл повторять.
 */
export class BybitError extends AppError {
  public readonly status?: number;
  public readonly code?: number;

  constructor(
    message: string,
    details: {
      status?: number;
      code?: number;
      retriable: boolean;
      /** Исходное значение, которое бросил bybit-api. */
      cause?: unknown;
    },
  ) {
    super(
      message,
      details.retriable,
      details.cause === undefined ? undefined : { cause: details.cause },
    );
    this.name = 'BybitError';
    this.status = details.status;
    this.code = details.code;
  }
}
