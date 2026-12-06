import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import type { IResult } from '@common/utils/result.interface';
import type { IDatabaseConnection } from './database.interface';

/** Класс, в котором декоратор ищет соединение — в поле database. */
type TransactionalHost = {
  database?: IDatabaseConnection;
};

type TransactionalMethod = (
  this: TransactionalHost,
  context: IContext,
  ...args: unknown[]
) => Promise<IResult<unknown, Error>>;

/**
 * Выполняет метод в одной транзакции.
 *
 * commit — после успешного результата, rollback — после исключительного. Ошибка
 * метода важнее ошибки отката. Брошенное исключение — баг, а не сбой: транзакция
 * откатывается, исключение пробрасывается как есть.
 *
 * Повторный вызов с тем же контекстом выполняется в уже открытой транзакции:
 * commit и rollback остаются внешнему методу, неуспешный результат внутреннего
 * возвращается вызывающему.
 *
 * Соглашения: соединение берётся из поля database класса, контекст — первый
 * аргумент метода, метод возвращает Result.
 */
export function Transactional(): MethodDecorator {
  return (_target, _propertyKey, descriptor) => {
    const typed = descriptor as TypedPropertyDescriptor<TransactionalMethod>;
    if (typeof typed.value !== 'function') {
      throw new TypeError('Transactional can decorate a method only');
    }
    const method = typed.value;

    typed.value = async function (
      this: TransactionalHost,
      context: IContext | undefined,
      ...args: unknown[]
    ): Promise<IResult<unknown, Error>> {
      const { database } = this;
      if (database === undefined) {
        throw new AppError('Transactional: the class has no database field');
      }
      if (context === undefined) {
        throw new AppError(
          'Transactional: the first argument must be a context',
        );
      }

      const isOwnerTransaction = context.getClient() === undefined;
      if (isOwnerTransaction) {
        const started = await database.startTransaction(context);
        if (started.isExceptional()) {
          return Result.fail(started.exception);
        }
      }

      let result: unknown;
      try {
        result = await method.call(this, context, ...args);
      } catch (error) {
        if (isOwnerTransaction) {
          await database.rollbackTransaction(context);
        }
        throw error;
      }

      if (!isResult(result)) {
        if (isOwnerTransaction) {
          await database.rollbackTransaction(context);
        }
        throw new AppError('Transactional: the method must return Result');
      }

      if (!isOwnerTransaction) {
        return result;
      }

      if (result.isExceptional()) {
        await database.rollbackTransaction(context);
        return result;
      }

      const committed = await database.commitTransaction(context);
      if (committed.isExceptional()) {
        return Result.fail(committed.exception);
      }

      return result;
    };
  };
}

function isResult(value: unknown): value is IResult<unknown, Error> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isExceptional' in value &&
    typeof value.isExceptional === 'function'
  );
}
